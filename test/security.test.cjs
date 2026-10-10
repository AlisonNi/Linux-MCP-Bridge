'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { init, modifyWorkspace, showUrl } = require('../src/setup.cjs');
const { loadConfig } = require('../src/config.cjs');
const { AuditLog } = require('../src/audit.cjs');

test('local token rotation, disable/enable and explicit write permission leave credential-free audit', async t => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-security-'));
  t.after(async () => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project'), config = path.join(base, 'private', 'workspaces.json');
  const auditFile = path.join(base, 'state', 'audit.jsonl');
  await fs.mkdir(root);
  const first = await init(root, 'test project', config, auditFile);
  const oldToken = (await loadConfig(config))[0].token;
  await modifyWorkspace(first.id, 'rotate', undefined, config, auditFile);
  const freshToken = (await loadConfig(config))[0].token;
  assert.notEqual(oldToken, freshToken);
  assert.match((await showUrl(6793, config))[0].url, new RegExp(freshToken + '$'));
  await modifyWorkspace(first.id, 'set-write', true, config, auditFile);
  assert.equal((await loadConfig(config))[0].write, true);
  await modifyWorkspace(first.id, 'disable', undefined, config, auditFile);
  assert.equal((await showUrl(6793, config)).length, 0);
  await modifyWorkspace(first.id, 'enable', undefined, config, auditFile);
  await modifyWorkspace(first.id, 'set-write', false, config, auditFile);
  assert.equal((await loadConfig(config))[0].write, false);
  const audit = await fs.readFile(auditFile, 'utf8');
  assert.match(audit, /config\.change\.completed/);
  assert.equal(audit.includes(oldToken), false);
  assert.equal(audit.includes(freshToken), false);
  assert.equal((await fs.stat(auditFile)).mode & 0o077, 0);
  assert.equal((await fs.stat(config)).mode & 0o077, 0);
  await fs.chmod(config, 0o644);
  await assert.rejects(loadConfig(config), /CONFIG_PERMISSIONS/);
});

test('audit path inside shared project is rejected before creating log', async t => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'lb-audit-deny-'));
  t.after(async () => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'workspace');
  await fs.mkdir(root);
  const file = path.join(root, 'state', 'audit.jsonl');
  await assert.rejects(new AuditLog(file).checkLocation([root]), /AUDIT_PATH_DENIED/);
  await assert.rejects(fs.stat(path.dirname(file)), /ENOENT/);
});
