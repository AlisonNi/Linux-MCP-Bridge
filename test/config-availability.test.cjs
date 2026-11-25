'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Availability of the local service when a workspace root is unreachable (for
// example an unmounted external drive): the broken entry is isolated, the rest
// of the service and the local CLI keep working, and public openings refuse.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const { init, showUrl, listWorkspaces, removeWorkspace } = require('../src/setup.cjs');
const { loadConfig, matchWorkspace, missingWorkspaceRoots } = require('../src/config.cjs');
const { runBridge } = require('../src/bridge.cjs');
const { start } = require('../src/server.cjs');

async function fixture(t) {
  const base = await mkTempDir('.lb-avail-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project'), cfg = path.join(base, 'private', 'workspaces.json'), audit = path.join(base, 'audit', 'audit.jsonl');
  await fs.mkdir(root);
  await init(root, 'main project', cfg, audit);
  return { base, root, cfg, audit };
}
async function appendUnreachable(cfg, { id = 'external-ref', name = 'reference', enabled = true, token = 'b'.repeat(64), root = null } = {}) {
  const raw = JSON.parse(await fs.readFile(cfg, 'utf8'));
  raw.workspaces.push({ id, name, root: root || path.join(path.dirname(cfg), '..', 'unmounted-drive', 'reference'),
    token, enabled, write: true, commands: true, shell: false });
  await fs.writeFile(cfg, JSON.stringify(raw, null, 2) + '\n');
  return raw;
}
test('an unreachable root isolates its own entry instead of the whole service', async t => {
  const f = await fixture(t), raw = await appendUnreachable(f.cfg);
  const list = await loadConfig(f.cfg);
  assert.equal(list.length, 1); assert.equal(list[0].name, 'main project');
  assert.equal(matchWorkspace(list, raw.workspaces[1].token), null);
  assert.ok(matchWorkspace(list, list[0].token));
  assert.equal((await showUrl(6793, f.cfg)).length, 1);
  const missing = await missingWorkspaceRoots(f.cfg);
  assert.equal(missing.length, 1); assert.equal(missing[0].id, 'external-ref');
  assert.equal(missing[0].name, 'reference'); assert.equal(missing[0].enabled, true);
  assert.ok(missing[0].root.includes('unmounted-drive'));
});
test('structural refusals stay fatal and are never masked as a missing root', async t => {
  const f = await fixture(t), raw = await appendUnreachable(f.cfg);
  raw.workspaces[1].token = raw.workspaces[0].token;
  await fs.writeFile(f.cfg, JSON.stringify(raw, null, 2) + '\n');
  await assert.rejects(loadConfig(f.cfg), /CONFIG_INVALID: workspace fields/);
  raw.workspaces[1].token = 'b'.repeat(64);
  raw.workspaces[1].root = '/';
  await fs.writeFile(f.cfg, JSON.stringify(raw, null, 2) + '\n');
  await assert.rejects(loadConfig(f.cfg), /CONFIG_INVALID: share a specific project directory/);
});
test('the local CLI lists and removes an unreachable entry, restoring the service', async t => {
  const f = await fixture(t); await appendUnreachable(f.cfg);
  const listed = await listWorkspaces(f.cfg);
  assert.equal(listed.length, 2);
  const unreachable = listed.find(w => w.missing === true);
  assert.ok(unreachable); assert.equal(unreachable.id, 'external-ref');
  assert.equal(unreachable.commandMode, 'unreachable'); assert.equal(unreachable.enabled, true);
  const removed = await removeWorkspace('external-ref', f.cfg, f.audit);
  assert.equal(removed.removed, true);
  assert.equal((await loadConfig(f.cfg)).length, 1);
  assert.deepEqual(await missingWorkspaceRoots(f.cfg), []);
  await assert.rejects(removeWorkspace((await loadConfig(f.cfg))[0].id, f.cfg, f.audit), /LAST_WORKSPACE/);
});
test('a public opening refuses to expose an enabled share whose root is unreachable', async t => {
  const f = await fixture(t); await appendUnreachable(f.cfg);
  const before = await fs.readFile(f.cfg);
  await assert.rejects(runBridge({ configPath: f.cfg, auditPath: f.audit, port: 0, statusPath: path.join(f.base, 'status.json'),
    tunnel: true, ack: 'I_UNDERSTAND_ALL_ENABLED_WORKSPACES_BECOME_PUBLIC', publicMs: 60000 }), /PUBLIC_WORKSPACE_ROOT_MISSING/);
  assert.deepEqual(await fs.readFile(f.cfg), before);
  assert.equal(await fs.stat(path.join(f.base, 'status.json')).then(() => true, () => false), false);
});
async function breakAllRoots(cfg) {
  const raw = JSON.parse(await fs.readFile(cfg, 'utf8'));
  raw.workspaces[0].root = path.join(path.dirname(cfg), '..', 'unmounted-drive', 'main');
  await fs.writeFile(cfg, JSON.stringify(raw, null, 2) + '\n');
  return raw;
}
test('a config with every root unreachable refuses startup with an actionable error', async t => {
  const f = await fixture(t);
  const raw = await breakAllRoots(f.cfg);
  const auditBefore = await fs.readFile(f.audit);
  await assert.rejects(start({ configPath: f.cfg, auditPath: f.audit, port: 0 }), error => {
    assert.match(error.message, /^SERVER_NO_ENABLED_WORKSPACE: 1 configured root\(s\) unreachable \(UNREACHABLE-ROOT: [a-zA-Z0-9_-]+\)/);
    assert.match(error.message, /scripts\/lb remove ID/);
    assert.doesNotMatch(error.message, /TypeError/);
    return true;
  });
  assert.deepEqual(await fs.readFile(f.audit), auditBefore);
  assert.deepEqual(await showUrl(6793, f.cfg), []);
  assert.equal((await missingWorkspaceRoots(f.cfg)).length, 1);
  assert.equal(raw.workspaces[0].enabled, true);
});
test('the loopback service still serves reachable shares while another root is isolated', async t => {
  const f = await fixture(t);
  const raw = await appendUnreachable(f.cfg);
  const bridge = await start({ configPath: f.cfg, auditPath: f.audit, port: 0 });
  t.after(() => bridge.stop());
  const base = 'http://127.0.0.1:' + bridge.port;
  assert.equal((await fetch(base + '/healthz')).status, 200);
  const good = (await loadConfig(f.cfg))[0].token;
  assert.equal((await fetch(base + '/mcp/' + good)).status, 400);
  const isolated = await fetch(base + '/mcp/' + raw.workspaces[1].token);
  assert.equal(isolated.status, 404);
  assert.equal((await isolated.json()).error, 'NOT_FOUND');
});
test('the local CLI reports unreachable roots without printing credentials', async t => {
  const f = await fixture(t); const raw = await appendUnreachable(f.cfg);
  const { stdout } = await run(process.execPath, [path.join(__dirname, '../src/setup.cjs'), 'unreachable'],
    { env: { ...process.env, LOCALBRIDGE_CONFIG_PATH: f.cfg } });
  assert.match(stdout, /UNREACHABLE-ROOT reference \[external-ref\] enabled=true/);
  assert.match(stdout, /scripts\/lb remove ID/);
  assert.match(stdout, /public opening refuses/);
  assert.doesNotMatch(stdout, /b{64}/);
  assert.equal(raw.workspaces[1].token, 'b'.repeat(64));
});
test('loopback bridge startup also refuses a fully unreachable config', async t => {
  const f = await fixture(t); await breakAllRoots(f.cfg);
  await assert.rejects(runBridge({ configPath: f.cfg, auditPath: f.audit, port: 0, statusPath: path.join(f.base, 'status.json') }),
    /BRIDGE_CONFIG_INVALID: no enabled, reachable workspace; UNREACHABLE-ROOT: main project/);
  assert.equal(await fs.stat(path.join(f.base, 'status.json')).then(() => true, () => false), false);
});
