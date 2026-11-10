'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { describeCommandRecovery, commandRecoverySchema } = require('../src/command-recovery.cjs');
const { instructions } = require('../src/agent.cjs');
const runtime = 'e8da8943-8888-4bcf-9d4b-a4f7b18ae69e';
for (const workerPrototype of [false, true]) for (const [archiveEnabled, archiveAvailable] of [[false, false], [true, false], [true, true]])
  for (const commandsEnabled of [false, true]) test(`recovery description: worker=${workerPrototype}, archive=${archiveEnabled}/${archiveAvailable}, commands=${commandsEnabled}`, () => {
    const input = { workerPrototype, executionRuntimeInstanceId: runtime, commandsEnabled, archiveEnabled, archiveAvailable }, before = structuredClone(input);
    const result = describeCommandRecovery(input);
    assert.equal(commandRecoverySchema.safeParse(result).success, true); assert.deepEqual(input, before);
    assert.equal(result.executionOwner, workerPrototype ? 'worker-process' : 'mcp-process');
    assert.equal(result.executionRuntimeInstanceId, runtime);
    assert.equal(result.sourceRuntimeComparison, workerPrototype ? 'commandBackend.workerRuntimeInstanceId' : 'runtimeInstanceId');
    assert.equal(result.commandsEnabled, commandsEnabled);
    assert.equal(result.results.confirmedResultsRecoverable, archiveAvailable);
    assert.equal(result.runningJobs.acrossExplicitMaintenanceHandoff, workerPrototype);
    assert.equal(result.runningJobs.acrossOrdinaryServiceRestart, false);
    assert.equal(result.runningJobs.acrossExecutionOwnerRestart, false); assert.equal(result.runningJobs.acrossDeviceRestart, false);
    assert.equal(result.advisoryOnly, true); assert.equal(result.grantsPermissions, false);
    assert.equal(result.renewsAccess, false); assert.equal(result.automaticReplay, false);
    // Schemas must not let clients interpret a modified description as replay or renewal support.
    for (const change of [{ automaticReplay: true }, { grantsPermissions: true }, { renewsAccess: true }, { extra: 'unknown' }])
      assert.equal(commandRecoverySchema.safeParse({ ...result, ...change }).success, false);
  });
test('recovery description: invalid facts cannot silently claim archive availability or a different runtime', () => {
  const base = { workerPrototype: false, executionRuntimeInstanceId: runtime, commandsEnabled: false, archiveEnabled: false, archiveAvailable: false };
  for (const change of [{ archiveAvailable: true }, { workerPrototype: 'false' }, { commandsEnabled: null },
    { archiveEnabled: 1 }, { archiveAvailable: undefined }, { executionRuntimeInstanceId: '' }, { executionRuntimeInstanceId: 'not-a-runtime' }])
    assert.throws(() => describeCommandRecovery({ ...base, ...change }), /COMMAND_RECOVERY_OPTIONS_INVALID/);
  assert.throws(() => describeCommandRecovery(), /COMMAND_RECOVERY_OPTIONS_INVALID/);
});
test('Agent instructions: both backends explain advisory semantics and retain legacy recovery guidance', () => {
  const workspace = { enabled: true, commands: true, shell: false, desktop: false };
  for (const workerPrototype of [false, true]) {
    const text = instructions(workspace, { workerPrototype });
    for (const term of ['connection_info.commandRecovery', 'sourceRuntimeComparison', 'JOB_INTERRUPTED', 'grants no permissions',
      'renews no access', 'If absent on an older server', 'historyRecovered', 'list_commands', 'get_command_output']) assert.ok(text.includes(term), term);
  }
});
