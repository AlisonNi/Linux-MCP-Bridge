'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
const { mcpClient } = require('../scripts/worker-mcp-check.cjs');
const { normalizeBuildProfiles } = require('../src/build.cjs');
const { start } = require('../src/server.cjs');

const target = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
const configure = ['/usr/bin/cmake', '-S', '@SOURCE@', '-B', '@OUTPUT@'];
const baseProfile = {
  id: 'native', requiredUid: process.getuid(), target, outputDir: 'build-results',
  sourceFiles: ['CMakeLists.txt', 'main.c', 'check.py'], compiler: '/usr/bin/gcc',
  actions: { configure: [configure], build: [configure, ['/usr/bin/cmake', '--build', '@OUTPUT@']],
    test: [['/usr/bin/python3', '/source/check.py']] },
  artifacts: [{ path: 'app', type: 'elf' }]
};
const files = {
  'CMakeLists.txt': 'cmake_minimum_required(VERSION 3.10)\nproject(fixture C)\nadd_executable(app main.c)\n',
  'main.c': 'int main(void) { return 0; }\n',
  'check.py': [
    'import os, pathlib, socket',
    'assert pathlib.Path.cwd() == pathlib.Path("/build")',
    'assert not pathlib.Path("/source/hidden.txt").exists()',
    'assert not pathlib.Path("/run/user").exists()',
    'try:',
    '    pathlib.Path("/source/main.c").write_text("bad")',
    'except OSError:',
    '    pass',
    'else:',
    '    raise AssertionError("source mounted writable")',
    'assert [name for _, name in socket.if_nameindex()] == ["lo"]',
    'print("BUILD_BOUNDARY_OK")'
  ].join('\n')
};

async function fixture(t, { profiles = [baseProfile], publicIngress = false } = {}) {
  const base = await mkTempDir('.lb-mcp-http-');
  let server;
  t.after(async () => { try { await server?.stop(); } finally { await fs.rm(base, { recursive: true, force: true }); } });
  const root = path.join(base, 'workspace');
  await fs.mkdir(root);
  await fs.mkdir(path.join(root, 'build-results'), { mode: 0o700 });
  for (const [name, content] of Object.entries({ ...files, 'hidden.txt': 'outside selected inputs' }))
    await fs.writeFile(path.join(root, name), content);
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(base, 'config.json');
  const auditPath = path.join(base, 'private', 'audit.jsonl');
  const workspaces = [{ id: 'w', name: 'test', root, token, enabled: true, write: false, commands: false, shell: false }];
  const save = async buildProfiles => {
    await fs.writeFile(configPath + '.tmp', JSON.stringify({ version: 2, workspaces: [{ ...workspaces[0], buildProfiles }] }), { mode: 0o600 });
    await fs.rename(configPath + '.tmp', configPath);
  };
  await save(profiles);
  const listen = () => start({ configPath, auditPath, port: 0, publicIngress });
  server = await listen();
  return { root, save, client: () => mcpClient(server.port, token), restart: async () => {
    await server.stop();
    server = await listen();
  } };
}

async function submit(client, args) {
  const call = await client.call('run_build', { profileId: 'native', action: 'build', waitMs: 10000, ...args });
  assert.equal(call.isError, undefined, JSON.stringify(call.structuredContent));
  return call.structuredContent;
}
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

test('build profiles reject paths, overlap and duplicate profile identifiers', () => {
  assert.deepEqual(normalizeBuildProfiles(undefined), []);
  for (const change of [{ sourceFiles: ['../secret'] }, { outputDir: 'main.c/sub' }, { requiredUid: 0 }, { actions: {} }])
    assert.throws(() => normalizeBuildProfiles([{ ...baseProfile, ...change }]), /invalid buildProfiles/);
  assert.throws(() => normalizeBuildProfiles([baseProfile, baseProfile]), /invalid buildProfiles/);
});

test('private opt-in builds configure, compile, verify and reuse a job without enabling Bash', {
  skip: ['/usr/bin/gcc', '/usr/bin/cmake', '/usr/bin/prlimit'].some(file => !existsSync(file))
}, async t => {
  const f = await fixture(t);
  const client = await f.client();
  const { tools } = await client.listTools();
  assert.ok(tools.some(tool => tool.name === 'run_build'));
  assert.ok(!tools.some(tool => tool.name === 'run_command'));
  const workspace = (await client.call('workspace_info')).structuredContent;
  assert.deepEqual(workspace.buildProfiles, [{ id: 'native', target, actions: ['configure', 'build', 'test'] }]);
  const config = await submit(client, { action: 'configure', idempotencyKey: 'configure' });
  assert.equal(config.success, true, config.output);
  const result = await submit(client, { idempotencyKey: 'compile' });
  assert.equal(result.success, true, result.output);
  assert.equal(result.kind, 'build');
  assert.equal(result.sandboxed, true);
  assert.match(result.sourceDigest, /^sha256:[a-f0-9]{64}$/);
  const bytes = await fs.readFile(path.join(f.root, result.outputPath, 'app'));
  assert.deepEqual(result.artifacts, [{ type: 'elf', path: 'app', architecture: target, bytes: bytes.length, sha256: sha(bytes) }]);
  const receipt = JSON.parse(await fs.readFile(path.join(f.root, result.receiptPath), 'utf8'));
  assert.equal(receipt.jobId, result.jobId);
  assert.equal(receipt.sourceDigest, result.sourceDigest);
  assert.deepEqual(receipt.artifacts, result.artifacts);
  assert.equal(existsSync(path.join(f.root, path.dirname(result.outputPath), 'source')), false);
  const newClient = await f.client();
  assert.equal((await submit(newClient, { idempotencyKey: 'compile' })).jobId, result.jobId);
  const conflict = await newClient.call('run_build', { profileId: 'native', action: 'test', idempotencyKey: 'compile' });
  assert.equal(conflict.structuredContent.error.code, 'BUILD_REQUEST_CONFLICT');
  const logged = await newClient.call('get_command_output', { jobId: result.jobId });
  assert.deepEqual(logged.structuredContent.artifacts, result.artifacts);
  assert.equal((await newClient.call('list_commands')).structuredContent.jobs.length, 2);
  const check = await submit(client, { action: 'test', idempotencyKey: 'test' });
  assert.equal(check.success, true, check.output);
  assert.match(check.output, /BUILD_BOUNDARY_OK/);
  assert.equal(await fs.readFile(path.join(f.root, 'main.c'), 'utf8'), files['main.c']);
  await f.restart();
  const restarted = await f.client();
  const duplicate = await restarted.call('run_build', { profileId: 'native', action: 'build', idempotencyKey: 'compile' });
  assert.equal(duplicate.structuredContent.error.code, 'BUILD_REQUEST_EXISTS');
  assert.equal(duplicate.structuredContent.error.details.receiptPath, result.receiptPath);
  await f.save(undefined);
  const hidden = await restarted.call('get_command_output', { jobId: result.jobId });
  assert.equal(hidden.structuredContent.error.code, 'JOB_NOT_FOUND');
});

test('build output is workspace-grant scoped and cancellation and revocation stop running builds', async t => {
  const slow = { ...baseProfile, actions: { test: [['/usr/bin/sleep', '30']] } };
  const f = await fixture(t, { profiles: [slow] });
  const client = await f.client();
  const startSlow = idempotencyKey => submit(client, { action: 'test', waitMs: 0, idempotencyKey });
  const cancelled = await startSlow('cancel');
  assert.equal(cancelled.completed, false);
  assert.equal((await client.call('cancel_command', { jobId: cancelled.jobId })).structuredContent.cancelRequested, true);
  assert.equal((await client.call('get_command_output', { jobId: cancelled.jobId, waitMs: 6000 })).structuredContent.reason, 'cancelled');
  const revoked = await startSlow('revoke');
  await f.save(undefined);
  const denied = await client.call('get_command_output', { jobId: revoked.jobId, waitMs: 0 });
  assert.equal(denied.structuredContent.error.code, 'JOB_NOT_FOUND');
  await new Promise(resolve => setTimeout(resolve, 3300));
  await f.save([slow]);
  const outcome = (await client.call('get_command_output', { jobId: revoked.jobId, waitMs: 6000 })).structuredContent;
  assert.equal(outcome.reason, 'revoked');
  assert.equal(outcome.completed, true);
});

test('public ingress omits build tools even if configured', async t => {
  const client = await (await fixture(t, { publicIngress: true })).client();
  assert.ok(!(await client.listTools()).tools.some(tool => tool.name === 'run_build'));
  assert.equal((await client.call('run_build', { profileId: 'native', action: 'test', idempotencyKey: 'test' })).structuredContent.error.code,
    'TOOL_NOT_FOUND');
});

test('build refuses unsafe source and rejects an artifact with a mismatched architecture', {
  skip: !existsSync('/usr/bin/gcc')
}, async t => {
  const bad = { ...baseProfile, target: target === 'aarch64' ? 'x86_64' : 'aarch64',
    actions: { build: [['@COMPILER@', '/source/main.c', '-o', 'app']] } };
  const f = await fixture(t, { profiles: [bad] });
  const client = await f.client();
  await fs.rename(path.join(f.root, 'main.c'), path.join(f.root, 'moved.c'));
  await fs.symlink('moved.c', path.join(f.root, 'main.c'));
  const unsafe = await client.call('run_build', { profileId: 'native', action: 'build', idempotencyKey: 'unsafe' });
  assert.equal(unsafe.structuredContent.error.code, 'BUILD_SOURCE_UNAVAILABLE');
  await fs.unlink(path.join(f.root, 'main.c'));
  await fs.rename(path.join(f.root, 'moved.c'), path.join(f.root, 'main.c'));
  const mismatch = await submit(client, { idempotencyKey: 'mismatch' });
  assert.equal(mismatch.exitCode, 0, mismatch.output);
  assert.equal(mismatch.success, false);
  assert.equal(mismatch.buildError, 'ARTIFACT_MISMATCH');
  assert.deepEqual(mismatch.artifacts, []);
});

test('x86_64 builds an ARM64 ELF using the owner-supplied cross compiler and sysroot', {
  skip: process.arch !== 'x64' || !existsSync('/usr/bin/aarch64-linux-gnu-gcc') || !existsSync('/usr/aarch64-linux-gnu')
}, async t => {
  const cross = { ...baseProfile, target: 'aarch64', compiler: '/usr/bin/aarch64-linux-gnu-gcc', sysroot: '/usr/aarch64-linux-gnu',
    actions: { build: [['@COMPILER@', '--sysroot', '@SYSROOT@', '-c', '/source/main.c', '-o', 'app.o']] },
    artifacts: [{ path: 'app.o', type: 'elf' }] };
  const client = await (await fixture(t, { profiles: [cross] })).client();
  const result = await submit(client, { idempotencyKey: 'cross' });
  assert.equal(result.success, true, result.output);
  assert.equal(result.artifacts[0].architecture, 'aarch64');
  assert.equal(result.sysroot, '/usr/aarch64-linux-gnu');
});
