'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { commandPolicy, upgradeConfig } = require('../src/command-policy.cjs');
const { loadConfig } = require('../src/config.cjs');
const { modifyWorkspace } = require('../src/setup.cjs');

test('legacy upgrades preserve execution boundary and disabled workspaces', () => {
  const legacy = { version: 1, workspaces: [{ id: 'on', shell: true }, { id: 'off', shell: false }] };
  const copy = JSON.stringify(legacy);
  const upgraded = upgradeConfig(legacy);
  assert.equal(upgraded.version, 2);
  assert.deepEqual(commandPolicy(upgraded.workspaces[0]), { enabled: true, host: false, mode: 'sandbox' });
  assert.deepEqual(commandPolicy(upgraded.workspaces[1]), { enabled: false, host: false, mode: 'disabled' });
  assert.equal(JSON.stringify(legacy), copy);
});

test('local policy changes migrate safely; host permission and command enable remain independent', async t => {
  const base = await mkTempDir('.lb-command-policy-');
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project');
  await fs.mkdir(root);
  const cfg = path.join(base, 'config.json');
  const audit = path.join(base, 'state', 'audit.jsonl');
  const token = crypto.randomBytes(32).toString('hex');
  await fs.writeFile(cfg, JSON.stringify({ version: 1, workspaces: [
    { id: 'project', name: 'project', root, token, enabled: true, write: true, shell: true }
  ] }), { mode: 0o600 });
  let w = (await loadConfig(cfg))[0];
  assert.equal(w.commands, true);
  assert.equal(w.shell, false);
  assert.equal(w.commandMode, 'sandbox');
  await modifyWorkspace('project', 'set-write', false, cfg, audit);
  const upgraded = JSON.parse(await fs.readFile(cfg, 'utf8'));
  assert.equal(upgraded.version, 2);
  assert.equal(upgraded.workspaces[0].token, token);
  assert.equal(upgraded.workspaces[0].shell, false);
  await modifyWorkspace('project', 'set-shell', true, cfg, audit);
  assert.equal((await loadConfig(cfg))[0].commandMode, 'host');
  await modifyWorkspace('project', 'set-commands', false, cfg, audit);
  w = (await loadConfig(cfg))[0];
  assert.equal(w.commandMode, 'disabled');
  assert.equal(w.shell, true);
  await modifyWorkspace('project', 'set-commands', true, cfg, audit);
  assert.equal((await loadConfig(cfg))[0].commandMode, 'host');
  await modifyWorkspace('project', 'set-shell', false, cfg, audit);
  assert.equal((await loadConfig(cfg))[0].commandMode, 'sandbox');
});
