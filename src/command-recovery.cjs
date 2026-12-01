'use strict';
// Read-only descriptions of the selected backend. Never an execution permit,
// a backend selector, a liveness check or an access-window renewal.
const { z } = require('zod');
const commandRecoverySchema = z.object({
  version: z.literal(1), advisoryOnly: z.literal(true), grantsPermissions: z.literal(false), renewsAccess: z.literal(false),
  commandsEnabled: z.boolean(), executionOwner: z.enum(['mcp-process', 'worker-process']),
  executionRuntimeInstanceId: z.string().uuid(),
  sourceRuntimeComparison: z.enum(['runtimeInstanceId', 'commandBackend.workerRuntimeInstanceId']),
  runningJobs: z.object({ acrossMcpSessions: z.literal(true), acrossOrdinaryServiceRestart: z.literal(false),
    acrossExplicitMaintenanceHandoff: z.boolean(), acrossExecutionOwnerRestart: z.literal(false),
    acrossDeviceRestart: z.literal(false) }).strict(),
  results: z.object({ archiveEnabled: z.boolean(), archiveAvailable: z.boolean(), confirmedResultsRecoverable: z.boolean(),
    unconfirmedResultCode: z.literal('JOB_INTERRUPTED') }).strict(),
  automaticReplay: z.literal(false)
}).strict().describe('Advisory backend recovery contract, not permission or proof that a job is alive. Maintenance survival requires an explicit local handoff within the original authorization. Recovered results never imply recovered processes.');

function describeCommandRecovery({ workerPrototype, explicitMaintenanceHandoff = workerPrototype,
  executionRuntimeInstanceId, commandsEnabled, archiveEnabled, archiveAvailable } = {}) {
  if ([workerPrototype, explicitMaintenanceHandoff, commandsEnabled, archiveEnabled, archiveAvailable].some(value => typeof value !== 'boolean') ||
      explicitMaintenanceHandoff && !workerPrototype ||
      archiveAvailable && !archiveEnabled || !z.string().uuid().safeParse(executionRuntimeInstanceId).success)
    throw new Error('COMMAND_RECOVERY_OPTIONS_INVALID');
  return {
    version: 1, advisoryOnly: true, grantsPermissions: false, renewsAccess: false, commandsEnabled,
    executionOwner: workerPrototype ? 'worker-process' : 'mcp-process', executionRuntimeInstanceId,
    sourceRuntimeComparison: workerPrototype ? 'commandBackend.workerRuntimeInstanceId' : 'runtimeInstanceId',
    runningJobs: { acrossMcpSessions: true, acrossOrdinaryServiceRestart: false,
      acrossExplicitMaintenanceHandoff: explicitMaintenanceHandoff, acrossExecutionOwnerRestart: false, acrossDeviceRestart: false },
    results: { archiveEnabled, archiveAvailable, confirmedResultsRecoverable: archiveAvailable, unconfirmedResultCode: 'JOB_INTERRUPTED' },
    automaticReplay: false
  };
}
module.exports = { describeCommandRecovery, commandRecoverySchema };
