'use strict';
// Contracts for the 16 coding tools shared by every MCP client.
const { z } = require('zod');
const { ACCESS_WINDOW_TOOLS } = require('./access-window.cjs');
const { commandRecoverySchema } = require('./command-recovery.cjs');
const text = z.string(), bool = z.boolean(), integer = z.number().int();
const object = shape => z.object(shape).passthrough();
const hostProbe = object({ available: bool, source: text, reason: text.optional() });
const observationGrant = z.object({ id: text, support: z.literal('supported'),
  access: z.enum(['allowed', 'denied']), verification: z.enum(['not_tested', 'verified', 'expired']) }).strict();
const journalEntry = z.object({ timestamp: text, priority: integer.min(0).max(7).nullable(),
  message: text.max(1024).nullable().optional(), messageTruncated: bool.optional() }).strict();
const accessWindowSchema = object({ observedAt: text, deadlineKnown: bool,
  expiresAt: text.nullable(), remainingSeconds: integer.nonnegative().nullable(),
  state: z.enum(['unknown', 'active', 'ending-soon', 'expired']), endingSoon: bool,
  warningThresholdSeconds: integer, advisoryOnly: z.literal(true), mayCloseEarlier: z.literal(true), guidance: text })
  .describe('Live advisory snapshot of the earliest known close time, including controller cleanup reserve. Unknown/null never means unlimited access. Does not renew access, alter timeouts or verify public connectivity.');
const errorSchema = object({ error: object({ code: text, category: z.enum(['permission', 'conflict', 'validation', 'git', 'storage', 'job', 'filesystem', 'internal']),
  message: text, recovery: text, retryable: bool, actionMayHaveCompleted: bool, requestId: text.optional(), details: z.record(z.unknown()).optional() }) });
const mode = z.enum(['disabled', 'sandbox', 'host']);
const hostShellAllowed = bool.describe('Effective host command permission: true only when commands are enabled and the owner selected shell=true.');
const lineEnding = z.enum(['lf', 'crlf', 'mixed', 'none']);
const version = text.describe('SHA-256 of the complete file, including original line endings.');
const scan = { visited: integer, truncated: bool, reason: text.nullable(), skippedProtected: integer,
  skippedGitignored: integer, skippedExcluded: integer, skippedSymlinks: integer };
const job = { jobId: text, status: z.enum(['running', 'stopping', 'exited', 'killed']), exitCode: integer.nullable(),
  archiveState: z.enum(['disabled', 'writing', 'complete', 'truncated', 'failed']).optional(),
  historyRecovered: bool.optional().describe('Result recovered from disk; does not imply a restored process.'),
  sourceRuntimeInstanceId: text.nullable().optional().describe('Runtime that originally executed this job. Default backend: compare connection_info.runtimeInstanceId. Experimental worker: compare commandBackend.workerRuntimeInstanceId instead. A different MCP identity or historyRecovered alone never proves a process survived.'),
  signal: text.nullable(), reason: text.nullable(), elapsedMs: integer, cwd: text, executionMode: mode,
  startedAt: text, endedAt: text.nullable(),
  completed: bool.describe('False means the job is still running or stopping; poll this same jobId. True means execution ended, not necessarily successfully.'),
  success: bool.describe('True only for a completed exit-0 job without a termination reason or signal. When completed=false, success=false means pending, not failure.'),
  nextPollAfterMs: integer.describe('Suggested delay before querying the same jobId again; zero after completion. Never resubmit the command to wait.'),
  outputIncluded: bool.describe('Whether this response includes output views; list_commands always omits them.'),
  truncationScope: z.enum(['response', 'retained-buffer']).describe('Scope of legacy ...Truncated flags: response views for run/get, retained buffers for list.'),
  outputBufferTruncated: bool.describe('The retained merged tail is shorter than the total output, regardless of response limits.'),
  outputHeadBufferTruncated: bool, stdoutBufferTruncated: bool, stderrBufferTruncated: bool };
const output = { output: text.describe('Merged stdout/stderr tail, kept for existing clients.'), outputTruncated: bool.describe('This response view is shorter than the total output; use outputBufferTruncated to distinguish retained data loss.'),
  totalOutputChars: integer, outputHead: text, outputHeadTruncated: bool,
  stdoutTail: text, stdoutTailTruncated: bool, stderrTail: text, stderrTailTruncated: bool,
  totalStdoutChars: integer, totalStderrChars: integer };
const targetArchitecture = z.enum(['x86_64', 'aarch64']);
const buildAction = z.enum(['configure', 'build', 'test']);
const buildFields = z.object({ kind: z.literal('build'), buildProfileId: text, buildAction,
  target: targetArchitecture, compiler: text.optional(), sysroot: text.optional(), profileDigest: text, sourceDigest: text, outputPath: text,
  buildError: text.optional(), receiptPath: text.optional(), artifacts: z.array(z.object({ path: text, type: z.enum(['file', 'elf']), bytes: integer,
    sha256: text, architecture: targetArchitecture.optional() }).strict()).max(8) });
const hardwareFrame = z.object({ sequence: integer, bytes: integer, sha256: text }).strict();
const hardwareFields = z.object({
  kind: z.literal('hardware'),
  hardwareKind: z.enum(['v4l2', 'rknn', 'rga']),
  hardwareExecution: z.enum(['fixture', 'v4l2-real', 'rk3588-real']),
  grantId: text,
  deviceId: text,
  scenarioId: text,
  hardwareState: z.enum(['running', 'stopping', 'passed', 'failed', 'interrupted', 'unknown']),
  cleanupVerified: bool.optional(),
  interruption: text.optional(),
  capture: z.object({
    width: integer,
    height: integer,
    pixelFormat: text,
    stride: integer,
    frames: z.array(hardwareFrame).max(8)
  }).strict().optional(),
  hardwareEvidence: z.record(z.unknown()).optional()
});
const schemas = {
  list_capabilities: z.object({ scope: z.literal('host'), accessBasis: z.literal('workspace_policy'),
    capabilities: z.array(observationGrant), sources: z.array(z.object({ sourceId: text, status: bool,
      journal: bool, includesMessages: bool }).strict()).max(16) }).strict(),
  inspect_environment: z.object({ scope: z.literal('host'), startedAt: text, sampledAt: text, nodeVersion: text,
    platform: hostProbe.extend({ platform: text, architecture: text, kernelRelease: text, distribution: hostProbe }),
    cpu: hostProbe, memory: hostProbe, storage: hostProbe, processes: hostProbe, network: hostProbe,
    toolPresence: z.record(z.object({ available: bool, source: text, reason: text.optional() }).strict()) }).strict(),
  query_diagnostics: z.object({ sourceId: text, kind: z.enum(['status', 'journal']), sampledAt: text, available: bool,
    reason: text.optional(), loadState: text.nullable().optional(), activeState: text.nullable().optional(),
    subState: text.nullable().optional(), result: text.nullable().optional(), execMainStatus: integer.nullable().optional(),
    since: text.optional(), until: text.optional(), entries: z.array(journalEntry).max(50).optional(),
    truncated: bool.optional(), visibility: z.literal('service-account-visible').optional() }).strict(),
  connection_info: object({ version: text, transport: text, runtimeInstanceId: text, agentExperienceVersion: integer,
    buildInfo: object({ kind: z.literal('startup-source-sha256'),
      sourceId: text.nullable().describe('Stable startup SHA-256 of top-level src/*.cjs, src/*.py and package manifests; null if unavailable. Not a Git SHA or dependency attestation.'),
      sourceFileCount: integer, sourceSnapshotAt: text.describe('Time the process captured the source snapshot, not a build timestamp.'), nodeVersion: text,
      sourceScope: z.array(text).describe('Coverage of sourceId; src patterns are top-level only. Scripts, tests, docs and configuration are excluded.'),
      artifacts: object({ pythonClient: object({ path: text, sourceId: text.nullable(), version: text.nullable() }),
        controller: object({ path: text, sourceId: text.nullable(), version: text.nullable() }) })
        .describe('Separate optional script snapshots captured at server startup; not included in sourceId. pythonClient describes the device reference script, not the client uploaded to an Agent.') }),
    commandPersistence: z.enum(['memory', 'worker-prototype', 'worker-native']), jobOwnership: z.literal('workspace'), interactiveShell: bool,
    commandRecovery: commandRecoverySchema.optional(),
    commandBackend: z.discriminatedUnion('kind', [
      object({ kind: z.literal('isolated-worker-mcp-v1'), experimental: z.literal(true), workerRuntimeInstanceId: text,
        authorizationExpiresAt: text, explicitMaintenanceHandoff: z.literal(true), processSurvivesDeviceRestart: z.literal(false), automaticReplay: z.literal(false) }),
      object({ kind: z.literal('native-worker-mcp-v1'), experimental: z.literal(true), workerRuntimeInstanceId: text, workerGenerationId: text,
        authorizationExpiresAt: text, explicitMaintenanceHandoff: bool, processSurvivesDeviceRestart: z.literal(false), automaticReplay: z.literal(false) }),
      object({ kind: z.literal('native-worker-archive-v1'), experimental: z.literal(true), workerRuntimeInstanceId: text,
        authorizationExpiresAt: text, explicitMaintenanceHandoff: z.literal(false), shutdownVerified: z.literal(true), readOnlyRecovery: z.literal(true),
        processSurvivesDeviceRestart: z.literal(false), automaticReplay: z.literal(false) })
    ]).optional(),
    errorContract: object({ toolFailure: text, domainCode: text, category: text, recovery: text, commandFailure: text, transportFailure: text }),
    resultArchive: object({ enabled: bool, available: bool, processSurvivesRestart: z.literal(false).describe('Restart of the command owner still loses running processes: MCP for the default backend, worker for the experimental backend. Explicit controller handoff is reported separately.'), automaticReplay: z.literal(false) }),
    commandsAvailable: bool, commandsEnabled: bool, hostShellAllowed, commandMode: mode, commandLimits: object({ maxRunning: integer, maxTimeoutSeconds: integer,
      maxWaitMs: integer, outputTailChars: integer, outputHeadChars: integer }), recovery: text }),
  workspace_info: object({ id: text, name: text, root: text, pathConvention: text, read: bool, write: bool,
    buildProfiles: z.array(z.object({ id: text, target: targetArchitecture, actions: z.array(buildAction) }).strict()).optional(),
    hardwareTests: z.object({
      execution: z.enum(['fixture', 'v4l2-real', 'rk3588-real']),
      capabilities: z.array(observationGrant),
      devices: z.array(z.object({ id: text, kind: z.enum(['v4l2', 'rknn', 'rga']), lockGroup: text, nodeName: text }).strict()),
      scenarios: z.array(z.object({ id: text, kind: z.enum(['v4l2', 'rknn', 'rga']) }).strict()),
      grants: z.array(z.object({ id: text, deviceId: text, scenarioId: text, expiresAt: text }).strict())
    }).strict().optional(),
    developmentContext: object({ workspaceId: text, projectPath: text, commandCwd: text, filesPersistAcrossCalls: bool,
      filesPersistAcrossSessions: bool, fileToolsAndSandboxShareRoot: bool, taskBoundary: text, requiresTaskAuthorization: bool }),
    commands: bool, shell: bool, commandsEnabled: bool, hostShellAllowed, commandMode: mode, legacyConfig: bool, desktop: bool, git: bool,
    persistentScratchPath: text.describe('Suggested workspace-relative parent for unique task directories; not created or allocated.'),
    scratchPathAllocated: z.literal(false), scratchPolicy: text, ephemeralPaths: z.array(text),
    commandSandbox: object({ available: bool, active: bool, scope: text, fileWriteSwitchConstrainsShell: bool,
      realDevicePassthrough: bool }), parallelism: object({ maxRunningCommands: integer, sharedAcrossAgents: bool, edits: text }) }),
  list_directory: object({ path: text, entries: z.array(object({ name: text, type: text,
    size: integer, mtime: text, isSymlink: bool })), offset: integer, totalEntries: integer, hasMore: bool }),
  find_files: object({ files: z.array(text), ...scan }),
  search_files: object({ matches: z.array(object({ path: text, line: integer,
    text: text.describe('Original line content including any U+FEFF BOM; LF/CRLF line endings are removed and display is limited to 1000 characters.'),
    before: z.array(text).optional(), after: z.array(text).optional() })), skippedLarge: integer, skippedBinary: integer, ...scan }),
  git_status: object({ repository: text, status: text, clean: bool }),
  git_diff: object({ repository: text, staged: bool, file: text.nullable(), diff: text,
    diffEmpty: bool.describe('Only the selected diff is empty; does not include untracked files or imply repository cleanliness.'),
    clean: bool.describe('Legacy alias of diffEmpty; use git_status.clean for repository status including untracked files.') }),
  read_file: object({ path: text, version, bytes: integer, totalLines: integer, startLine: integer,
    rangeStatus: z.enum(['content', 'empty-file', 'beyond-eof']).describe('Distinguishes actual content from empty file or a request past EOF. Empty results retain legacy endLine=startLine-1; do not interpret that as a nonempty interval.'),
    endLine: integer.describe('Inclusive last returned line; equals startLine-1 for an empty range or a request beyond EOF.'),
    content: text.describe('Exact selected UTF-8 text, preserving line endings and U+FEFF at the start of a BOM file when line 1 is selected.'),
    hasUtf8Bom: bool.describe('Whether the entire file begins with a UTF-8 BOM, even when this page starts after line 1.'),
    hasMore: bool, nextStartLine: integer.nullable(), lineEnding }),
  create_directory: object({ path: text, created: bool }),
  write_file: object({ path: text, version, bytes: integer, created: bool }),
  apply_patch: object({ path: text, previousVersion: version, proposedVersion: version, bytesBefore: integer,
    bytesAfter: integer, hunksApplied: integer, dryRun: bool.optional(), unchanged: bool.optional(), version: version.optional() }),
  list_skills: object({ directory: text, enabled: bool, count: integer, skills: z.array(object({ name: text, title: text,
    description: text, scope: text, directory: text, skillFile: text, loaded: bool, enabled: bool })) }),
  get_skill: object({ name: text, file: text, content: text }),
  run_command: object({ ...job, ...output, sandboxed: bool, timeoutSeconds: integer,
    ignoredFields: z.array(text).optional() }),
  run_build: object({ ...job, ...output, sandboxed: z.literal(true), timeoutSeconds: integer, ...buildFields.shape }),
  run_hardware_test: object({ ...job, ...output, ...hardwareFields.shape }),
  get_command_output: object({ ...job, ...output, ...buildFields.partial().shape, ...hardwareFields.partial().shape, kind: z.enum(['build', 'hardware']).optional(), archivedLog: object({ content: text, offset: integer, nextOffset: integer,
    hasMore: bool, storedBytes: integer, totalBytes: integer, totalBytesKnown: bool, truncated: bool,
    completedResultAvailable: bool, sourceRuntimeInstanceId: text }).optional() }),
  cancel_command: object({ jobId: text, cancelRequested: bool, status: text }),
  list_commands: object({ count: integer, jobs: z.array(object({ ...job, ...buildFields.partial().shape, ...hardwareFields.partial().shape, kind: z.enum(['build', 'hardware']).optional(), outputIncluded: z.literal(false),
    truncationScope: z.literal('retained-buffer'), outputTruncated: bool, outputHeadTruncated: bool,
    stdoutTailTruncated: bool, stderrTailTruncated: bool, totalOutputChars: integer, totalStdoutChars: integer, totalStderrChars: integer })) })
};
for (const name of ACCESS_WINDOW_TOOLS) schemas[name] = schemas[name].extend({ accessWindow: accessWindowSchema.optional() });
const pathDescription = 'Workspace-relative path using /; no absolute paths, .., symbolic links or protected components. Use . for the workspace root.';
const descriptions = {
  list_directory: { path: pathDescription, offset: 'Zero-based offset in the sorted, filtered directory entries.', limit: 'Maximum entries in this page (1..500).' },
  find_files: { path: pathDescription, patterns: 'OR-ed globs relative to path: * matches within one component, ** spans directories, ? matches one character; no brace expansion.',
    maxResults: 'Maximum returned files; truncated/reason describe any incomplete scan.', maxDepth: 'Maximum directory descent below path (0 scans only its direct files).', respectGitignore: 'Honor supported .gitignore rules; protected and dependency paths remain excluded even when false.' },
  search_files: { path: pathDescription, pattern: 'Nonempty literal text by default; a JavaScript regular expression when isRegex=true.',
    include: 'OR-ed globs relative to path that select files to search, e.g. ["**/*.py"].', caseSensitive: 'Match letter case exactly when true.',
    isRegex: 'Run a bounded JavaScript regular expression in an isolated worker; no global flags.', respectGitignore: 'Honor supported .gitignore rules; protected and dependency paths remain excluded.',
    contextLines: 'Surrounding lines per match (0..3); each returned line is bounded.', maxResults: 'Maximum matching lines; always inspect truncated and reason before concluding absence.',
    maxDepth: 'Maximum directory descent below path (0 scans only its direct files).' },
  git_status: { path: 'Workspace-relative directory inside the Git repository; its repository root must also be inside the workspace.' },
  git_diff: { path: 'Workspace-relative directory inside the Git repository.', file: 'Optional literal path relative to the selected directory; no glob or Git pathspec expansion. May identify a deleted tracked file.', staged: 'Show the index diff when true, or the working-tree diff when false.' },
  read_file: { path: pathDescription, startLine: 'First line, 1-based and inclusive.', endLine: 'Last line, 1-based and inclusive; omitted means through the end of the file.',
    maxBytes: 'Maximum UTF-8 bytes returned on whole-line boundaries (1..524288); LINE_LIMIT means the first selected line alone is too large. Version always covers the entire file.' },
  write_file: { path: pathDescription, content: 'Complete UTF-8 text replacing the file (up to 4 MiB), preserving the intended line endings.',
    expectedVersion: 'Latest full-file sha256:... returned by read_file; exactly new only when creating a file.', createParents: 'Create missing parent directories after path validation; default false. Directories already created remain if the final write fails.' },
  apply_patch: { path: pathDescription, expectedVersion: 'Latest full-file sha256:... from read_file.',
    hunks: 'Ordered exact replacements. Each nonempty oldText must occur exactly once in the result of earlier hunks; preserve whitespace and CRLF. Failure reports a 1-based hunkIndex.',
    dryRun: 'Validate and return proposed versions/byte counts without writing the file.' },
  get_skill: { name: 'Exact discovered skill name returned by list_skills.', file: 'Relative path within the skill folder; defaults to SKILL.md. Read referenced files rather than calling the skill name as a tool.' },
  run_command: { command: 'Non-interactive Bash command on the remote device; shell state does not persist between jobs. Keep services in the foreground to manage their lifetime.',
    cwd: pathDescription, timeoutSeconds: 'Total job lifetime in seconds (1..600), independent of waitMs; default 60.',
    waitMs: 'Wait up to 10000 ms for this same job to finish (default 0); return completed/success directly if finished, otherwise poll the returned jobId. Never resubmit to wait.',
    allowUnsandboxed: 'Deprecated and ignored; true is reported in ignoredFields. Only local owner policy selects sandbox/host mode.' },
  get_command_output: { jobId: 'Existing jobId from run_command or list_commands in this workspace; works across MCP sessions.',
    tailChars: 'Maximum merged tail characters (0..65536); 0 suppresses output tails. Stream-specific tails are also bounded.',
    headChars: 'Maximum retained beginning characters (0..4096); defaults to 4096, or 0 when tailChars=0. An explicit value overrides this default.',
    waitMs: 'Long-poll this existing job for up to 10000 ms, returning immediately if already finished; default 0.',
    logOffset: 'Optional merged archive log UTF-8 byte offset; begin at 0 then use archivedLog.nextOffset. Requires connection_info.resultArchive.available.',
    logBytes: 'Archive page size in bytes (4..65536), default 65536. Without logOffset no log page is requested.' },
  cancel_command: { jobId: 'Existing jobId in this workspace. Cancellation is idempotent; inspect the final state afterwards.' }
};
function describeInputs(name, shape) {
  const info = descriptions[name];
  if (!info) return shape;
  return Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, info[key] ? schema.describe(info[key]) : schema]));
}
module.exports = { outputSchema: name => schemas[name], errorSchema, describeInputs };
