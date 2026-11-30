'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { normalizeConfig } = require('../src/config.cjs');
const { queryLinuxDiagnostics } = require('../src/linux-observation.cjs');
const { start } = require('../src/server.cjs');

const names = ['list_capabilities', 'inspect_environment', 'query_diagnostics'];
const source = { id: 'fixture', unit: 'localbridge-observation-absent-fixture.service', manager: 'system' };
const now = Date.parse('2026-01-02T12:00:00.123Z');

async function fixture(t, linuxObservation) {
  const base = await mkTempDir('.lb-mcp-http-');
  let server;
  t.after(async () => { try { await server?.stop(); } finally { await fs.rm(base, { recursive: true, force: true }); } });
  const root = path.join(base, 'workspace');
  await fs.mkdir(root);
  const token = crypto.randomBytes(32).toString('hex');
  const workspace = { id: 'linux-observation', name: 'test', root, token, enabled: true, write: false, commands: false, shell: false };
  const configPath = path.join(base, 'config.json');
  const auditPath = path.join(base, 'audit', 'audit.jsonl');
  const save = async policy => {
    const temp = configPath + '.next';
    await fs.writeFile(temp, JSON.stringify({ version: 2, workspaces: [{ ...workspace, linuxObservation: policy }] }), { mode: 0o600 });
    await fs.rename(temp, configPath);
  };
  await save(linuxObservation);
  server = await start({ configPath, auditPath, port: 0 });
  return { root, auditPath, save, client: () => mcpClient(server.port, token) };
}

const linuxTools = async client => (await client.listTools()).tools.map(tool => tool.name).filter(name => names.includes(name));
const code = result => result.structuredContent.error?.code;

test('Linux grants are version 2 private configuration, exact, and opt-in per operation', async () => {
  const workspace = { id: 'config', name: 'test', root: __dirname, token: 'a'.repeat(64),
    enabled: true, write: false, commands: false, shell: false };
  const normalize = (changes, version = 2) => normalizeConfig({ version, workspaces: [{ ...workspace, ...changes }] },
    () => '/unused-fixture-config');
  const [bare] = await normalize({});
  assert.equal(Object.hasOwn(bare, 'linuxObservation'), false);
  await assert.rejects(normalize({ publicReadOnly: true, linuxObservation: { hostObserve: true } }), /private version 2/);
  await assert.rejects(normalize({ commands: undefined, linuxObservation: { hostObserve: true } }, 1), /private version 2/);
  for (const policy of [{ hostObserve: 'yes' }, { other: true }, { sources: [{ ...source, journal: true, unit: '*.service' }] },
    { sources: [{ ...source, status: true, unit: source.unit + '\n' }] },
    { sources: [{ ...source, status: true, includeMessages: true }] },
    { sources: [{ ...source, status: true }, { ...source, journal: true }] }]) {
    await assert.rejects(normalize({ linuxObservation: policy }), /invalid linuxObservation/);
  }
});

test('private Linux MCP discovers only grants and projects a bounded host snapshot', async t => {
  const f = await fixture(t);
  const original = await f.client();
  assert.deepEqual(await linuxTools(original), []);
  await f.save({ hostObserve: true });
  assert.equal(code(await original.call('inspect_environment')), 'TOOL_NOT_FOUND');
  const client = await f.client();
  assert.deepEqual(await linuxTools(client), ['list_capabilities', 'inspect_environment']);
  const discovery = (await client.call('list_capabilities')).structuredContent;
  assert.equal(discovery.accessBasis, 'workspace_policy');
  assert.deepEqual(discovery.capabilities, [
    { id: 'host.observe', support: 'supported', access: 'allowed', verification: 'not_tested' },
    { id: 'unit.status', support: 'supported', access: 'denied', verification: 'not_tested' },
    { id: 'logs.read', support: 'supported', access: 'denied', verification: 'not_tested' }
  ]);
  assert.equal(code(await client.call('inspect_environment', { cpuSampleMs: 1 })), 'INVALID_ARGUMENT');
  const snapshot = (await client.call('inspect_environment', { cpuSampleMs: 50 })).structuredContent;
  assert.equal(snapshot.scope, 'host');
  assert.equal(snapshot.platform.architecture, process.arch);
  assert.equal(snapshot.nodeVersion, process.versions.node);
  assert.equal(snapshot.memory.available, true);
  assert.equal(snapshot.storage.available, true);
  assert.equal(snapshot.processes.available, true);
  assert.ok(Number.isInteger(snapshot.network.interfaceCount));
  assert.equal(typeof snapshot.toolPresence.systemctl.available, 'boolean');
  assert.equal(Object.hasOwn(snapshot.toolPresence.systemctl, 'path'), false);
  assert.equal(Object.hasOwn(snapshot.storage, 'workspace'), false);
  assert.equal(Object.hasOwn(snapshot.network, 'interfaces'), false);
  assert.equal(Object.hasOwn(snapshot, 'cameras'), false);
  assert.equal(JSON.stringify(snapshot).includes(f.root), false);
  await f.save(undefined);
  assert.equal(code(await client.call('inspect_environment')), 'PERMISSION_DENIED');
});

test('revocation during a host observation withholds its result', async t => {
  const f = await fixture(t, { hostObserve: true });
  const client = await f.client();
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const statfs = fs.statfs;
  t.mock.method(fs, 'statfs', async (...args) => {
    if (args[0] === f.root) { entered.resolve(); await release.promise; }
    return statfs(...args);
  });
  const request = client.call('inspect_environment', { cpuSampleMs: 50 });
  try {
    await Promise.race([entered.promise, request.then(() => assert.fail('collector did not reach statfs'))]);
    await f.save(undefined);
  } finally { release.resolve(); }
  const result = await request;
  assert.equal(code(result), 'PERMISSION_DENIED');
  assert.equal(result.structuredContent.error.actionMayHaveCompleted, false);
  assert.equal(Object.hasOwn(result.structuredContent, 'storage'), false);
});

test('diagnostic MCP grants exact aliases and isolates status from journal access', async t => {
  const f = await fixture(t, { sources: [{ ...source, status: true }] });
  const client = await f.client();
  assert.deepEqual(await linuxTools(client), ['list_capabilities', 'query_diagnostics']);
  const listing = (await client.call('list_capabilities')).structuredContent;
  assert.deepEqual(listing.sources, [{ sourceId: source.id, status: true, journal: false, includesMessages: false }]);
  assert.equal(JSON.stringify(listing).includes(source.unit), false);
  assert.equal(code(await client.call('query_diagnostics', { sourceId: 'ungranted', kind: 'status' })), 'PERMISSION_DENIED');
  assert.equal(code(await client.call('query_diagnostics', { sourceId: source.id, kind: 'journal' })), 'PERMISSION_DENIED');
  assert.equal(code(await client.call('query_diagnostics', { sourceId: source.id, kind: 'status', unit: source.unit })), 'INVALID_ARGUMENT');
  assert.equal(code(await client.call('query_diagnostics', { sourceId: source.id, kind: 'status', limit: 1 })), 'INVALID_ARGUMENT');
  const status = (await client.call('query_diagnostics', { sourceId: source.id, kind: 'status' })).structuredContent;
  assert.equal(status.available, false);
  assert.match(status.reason, /^(UNIT_NOT_FOUND|UNIT_IDENTITY_UNVERIFIED|UTILITY_UNAVAILABLE|QUERY_FAILED|MANAGER_UNAVAILABLE|ACCESS_DENIED)$/);
  await f.save({ sources: [{ ...source, journal: true }] });
  assert.equal(code(await client.call('query_diagnostics', { sourceId: source.id, kind: 'status' })), 'PERMISSION_DENIED');
  const journal = (await client.call('query_diagnostics', { sourceId: source.id, kind: 'journal', lookbackSeconds: 1 })).structuredContent;
  assert.equal(journal.kind, 'journal');
  if (journal.available) assert.deepEqual(journal.entries, []);
  else assert.ok(journal.reason);
  const audit = await fs.readFile(f.auditPath, 'utf8');
  assert.equal(audit.includes(source.unit), false);
  assert.equal(audit.includes('ungranted'), false);
});

test('diagnostics use fixed local binaries, verify journal origin and bound result fields', async () => {
  const grant = { ...source, manager: 'user', status: true, journal: true };
  const workspace = { linuxObservation: { sources: [grant] } };
  const row = { _SYSTEMD_USER_UNIT: source.unit, _SYSTEMD_OWNER_UID: String(process.getuid()),
    __REALTIME_TIMESTAMP: String((now - 1000) * 1000), PRIORITY: '3', MESSAGE: 'fixture\x1b' + 'a'.repeat(1024), _CMDLINE: 'private' };
  const args = { sourceId: source.id, kind: 'journal', limit: 1, lookbackSeconds: 60, maxPriority: 4 };
  const run = async (file, argv, options) => {
    assert.equal(file, '/usr/bin/journalctl');
    const until = Math.floor(now / 1000);
    assert.deepEqual(argv.slice(0, 6), ['--user', '--no-pager', '--boot=0', '--since=@' + (until - 60),
      '--until=@' + until, '--lines=2']);
    assert.ok(argv.includes('--priority=0..4'));
    assert.deepEqual(argv.slice(-3), ['--', '_SYSTEMD_USER_UNIT=' + source.unit, '_SYSTEMD_OWNER_UID=' + process.getuid()]);
    assert.equal(options.timeout, 2500);
    assert.equal(options.env.XDG_RUNTIME_DIR, '/run/user/' + process.getuid());
    return { stdout: [row, row].map(value => JSON.stringify(value)).join('\n'), stderr: '' };
  };
  const inspect = async (command = run) => queryLinuxDiagnostics(workspace, args, { now: () => now, run: command });
  const metadata = await inspect();
  assert.equal(metadata.truncated, true);
  assert.equal(Date.parse(metadata.until) - Date.parse(metadata.since), 60000);
  assert.deepEqual(metadata.entries, [{ timestamp: '2026-01-02T11:59:59.123Z', priority: 3 }]);
  grant.includeMessages = true;
  const withMessage = await inspect();
  assert.equal(withMessage.entries[0].message.length, 1024);
  assert.equal(withMessage.entries[0].messageTruncated, true);
  assert.equal(withMessage.entries[0].message.includes('\x1b'), false);
  assert.equal(JSON.stringify(withMessage).includes('_CMDLINE'), false);
  assert.equal((await inspect(async () => ({ stdout: JSON.stringify({ ...row, _SYSTEMD_OWNER_UID: '99999' }) }))).reason, 'JOURNAL_SCOPE_UNVERIFIED');
  assert.equal((await inspect(async () => ({ stdout: '', stderr: 'insufficient permissions' }))).reason, 'ACCESS_DENIED');
  assert.equal((await inspect(async () => ({ stdout: '', stderr: 'No journal files were found.' }))).reason, 'JOURNAL_UNAVAILABLE');
  assert.equal((await inspect(async () => { throw Object.assign(Error('private details'), { killed: true }); })).reason, 'TIMEOUT');
  const status = await queryLinuxDiagnostics(workspace, { sourceId: source.id, kind: 'status' }, { now: () => now,
    run: async (file, argv) => {
      assert.equal(file, '/usr/bin/systemctl');
      assert.deepEqual(argv.slice(-2), ['--', source.unit]);
      assert.ok(argv.includes('show'));
      return { stdout: 'Id=' + source.unit + '\nLoadState=loaded\nActiveState=failed\nSubState=failed\nExecMainStatus=42\nResult=exit-code\nMainPID=123\n' };
    } });
  assert.equal(status.execMainStatus, 42);
  assert.equal(status.activeState, 'failed');
  assert.equal(Object.hasOwn(status, 'MainPID'), false);
});
