'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const skills = require('../src/skills.cjs');

async function fixture(t) {
  const base = await mkTempDir('.lb-skills-');
  const root = path.join(base, 'workspace'), global = path.join(base, 'global');
  await fs.mkdir(path.join(root, '.skills'), { recursive: true });
  await fs.mkdir(global);
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  return { base, root, global };
}
async function addSkill(root, directory, file = 'SKILL.md', name = directory) {
  const dir = path.join(root, directory);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, file), `---\nname: ${name}\ntitle: Example\ndescription: Safe fixture\n---\nFollow these instructions.\n`);
  return dir;
}

test('Skills retain global/workspace discovery, lowercase instructions and relative references', async t => {
  const f = await fixture(t);
  await addSkill(f.global, 'global-example');
  const dir = await addSkill(path.join(f.root, '.skills'), 'workspace-example', 'skill.md');
  await fs.mkdir(path.join(dir, 'docs'));
  await fs.writeFile(path.join(dir, 'docs', 'guide.txt'), 'nested resource');
  const list = skills.listSkills(f.global, f.root);
  assert.deepEqual(list.skills.map(s => [s.name, s.scope]), [['global-example', 'global'], ['workspace-example', 'workspace']]);
  assert.match((await skills.readSkillFile(f.global, f.root, 'workspace-example')).content, /Follow these instructions/);
  assert.equal((await skills.readSkillFile(f.global, f.root, 'workspace-example', 'docs/guide.txt')).content, 'nested resource');
  assert.deepEqual(skills.listSkills(path.join(f.base, 'not-created'), null).skills, []);
});

test('Skills ignore symlink roots, ancestor directories and skill instruction files', async t => {
  const f = await fixture(t);
  const dir = await addSkill(f.global, 'safe');
  const linkedRoot = path.join(f.base, 'linked-global'); await fs.symlink(f.global, linkedRoot);
  assert.deepEqual(skills.listSkills(linkedRoot, null).skills, []);
  const parent = path.join(f.base, 'parent'); await fs.mkdir(parent);
  const nestedRoot = path.join(parent, 'skills'); await fs.mkdir(nestedRoot);
  await addSkill(nestedRoot, 'nested');
  const linkedParent = path.join(f.base, 'linked-parent'); await fs.symlink(parent, linkedParent);
  assert.deepEqual(skills.listSkills(path.join(linkedParent, 'skills'), null).skills, []);
  await fs.symlink(dir, path.join(f.root, '.skills', 'linked-skill'));
  const instructionDir = path.join(f.root, '.skills', 'linked-instructions'); await fs.mkdir(instructionDir);
  await fs.symlink(path.join(dir, 'SKILL.md'), path.join(instructionDir, 'SKILL.md'));
  assert.deepEqual(skills.listSkills(null, f.root).skills, []);
  await fs.rm(path.join(f.root, '.skills'), { recursive: true });
  await fs.symlink(f.global, path.join(f.root, '.skills'));
  assert.deepEqual(skills.listSkills(null, f.root).skills, []);
});

test('Skills refuse symlink references, including symlink parent components', async t => {
  const f = await fixture(t);
  const dir = await addSkill(f.global, 'safe');
  const outside = path.join(f.base, 'private'); await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, 'credentials.json'), 'FAKE_PRIVATE_VALUE');
  await fs.symlink(path.join(outside, 'credentials.json'), path.join(dir, 'linked.json'));
  await fs.symlink(outside, path.join(dir, 'linked-directory'));
  for (const file of ['linked.json', 'linked-directory/credentials.json'])
    await assert.rejects(skills.readSkillFile(f.global, f.root, 'safe', file), /PATH_DENIED/);
  assert.equal(await fs.readFile(path.join(outside, 'credentials.json'), 'utf8'), 'FAKE_PRIVATE_VALUE');
});

test('Skills strictly reject absolute paths and traversal instead of normalizing them', async t => {
  const f = await fixture(t); await addSkill(f.global, 'safe');
  for (const file of ['/SKILL.md', '../SKILL.md', 'docs/../SKILL.md', './SKILL.md', 'C:\\SKILL.md', 'docs\\guide.txt', 'docs//guide.txt'])
    await assert.rejects(skills.readSkillFile(f.global, f.root, 'safe', file), /PATH_DENIED/);
});

test('Skills bound both instruction metadata and referenced file reads', async t => {
  const f = await fixture(t); const dir = await addSkill(f.global, 'safe');
  await fs.writeFile(path.join(dir, 'large.txt'), 'x'.repeat(1024 * 1024 + 1));
  await assert.rejects(skills.readSkillFile(f.global, f.root, 'safe', 'large.txt'), /FILE_TOO_LARGE/);
  const big = path.join(f.global, 'oversized'); await fs.mkdir(big);
  await fs.copyFile(path.join(dir, 'large.txt'), path.join(big, 'SKILL.md'));
  assert.deepEqual(skills.listSkills(f.global, f.root).skills.map(s => s.name), ['safe']);
});

test('MCP get_skill cannot read a linked private config when commands are disabled', async t => {
  const { createApp } = require('../src/server.cjs');
  const { AuditLog } = require('../src/audit.cjs');
  const f = await fixture(t);
  const dir = await addSkill(path.join(f.root, '.skills'), 'safe');
  const config = path.join(f.base, 'private-config.json');
  const token = 'd5'.repeat(32), privateMarker = 'FAKE_PRIVATE_CONFIG_VALUE';
  await fs.writeFile(config, JSON.stringify({ version: 2, privateMarker, workspaces: [{ id: 'skills-test', name: 'Skills fixture',
    root: f.root, token, enabled: true, write: false, commands: false, shell: false }] }), { mode: 0o600 });
  await fs.symlink(config, path.join(dir, 'config.json'));
  const original = process.env.LOCALBRIDGE_SKILLS_DIR;
  process.env.LOCALBRIDGE_SKILLS_DIR = f.global;
  t.after(() => { if (original === undefined) delete process.env.LOCALBRIDGE_SKILLS_DIR; else process.env.LOCALBRIDGE_SKILLS_DIR = original; });
  const bridge = createApp({ configPath: config, audit: new AuditLog(path.join(f.base, 'audit.jsonl')) });
  const http = await new Promise(resolve => { const server = bridge.app.listen(0, '127.0.0.1', () => resolve(server)); });
  t.after(async () => { await bridge.close(); http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); });
  const url = `http://127.0.0.1:${http.address().port}/mcp/${token}`;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  const initial = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
    protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'skills-security-test', version: '1' } } }) });
  assert.equal(initial.status, 200);
  headers['Mcp-Session-Id'] = initial.headers.get('mcp-session-id');
  await fetch(url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  const request = async (id, method, params) => {
    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
    return response.json();
  };
  const listed = await request(2, 'tools/list', {});
  assert.equal(listed.result.tools.some(tool => tool.name === 'run_command'), false);
  const rejected = await request(3, 'tools/call', { name: 'get_skill', arguments: { name: 'safe', file: 'config.json' } });
  assert.equal(rejected.result.isError, true);
  assert.equal(rejected.result.structuredContent.error.code, 'PATH_DENIED');
  assert.equal(rejected.result.structuredContent.error.actionMayHaveCompleted, false);
  assert.equal(JSON.stringify(rejected).includes(privateMarker), false);
});
