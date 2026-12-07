'use strict';
// Shared MCP endpoint for ChatGPT and Arena. Command enable and sandbox/host mode are managed locally.
const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { isInitializeRequest } = require('@modelcontextprotocol/sdk/types.js');
const { z } = require('zod');
const files = require('./files.cjs');
const search = require('./search.cjs');
const git = require('./git.cjs');
const { loadConfig, matchWorkspace, missingWorkspaceRoots } = require('./config.cjs');
const { AuditLog, defaultAuditPath } = require('./audit.cjs');
const { assertPublicReady } = require('./public.cjs');
const { Jobs, LIMITS } = require('./jobs.cjs');
const { JobArchive } = require('./job-archive.cjs');
const { DesktopManager, DesktopHelper } = require('./desktop.cjs');
const skills = require('./skills.cjs');
const agent = require('./agent.cjs');
const { findBwrap } = require('./jobs.cjs');
const { commandPolicy } = require('./command-policy.cjs');
const { outputSchema, describeInputs } = require('./tool-schemas.cjs');
const { installToolCalls, MAX_TOOL_INPUT_ELEMENTS } = require('./tool-calls.cjs');
const { buildInfo } = require('./build-info.cjs');
const { appOptions, effectiveConfigPath } = require('./worker-backend-optin.cjs');
const { accessWindow, ACCESS_WINDOW_TOOLS } = require('./access-window.cjs');
const { describeCommandRecovery } = require('./command-recovery.cjs');
const { registerLinuxTools } = require('./linux-observation.cjs');
const { BuildJobs, buildInput } = require('./build.cjs');
const { HardwareTestJobs, hardwareTestInput } = require('./hardware-test.cjs');
const { resolveRk3588HardwareAdapter } = require('./rk3588-hardware-optin.cjs');
const VERSION = '0.6.0';

const GROUP_READ_TOOLS = new Set(['connection_info', 'workspace_info', 'list_directory', 'find_files', 'search_files', 'read_file']);
function makeServer(workspace, active, audit, jobs, owner, desktop, runtimeInstanceId, getAccessWindow, allowLinux, builds, hardware, verifySharedWorkspace) {
  const groupRead = workspace.filesystemTrust?.mode === 'group-read';
  const trustedGroup = workspace.filesystemTrust?.mode === 'trusted-group';
  const shared = groupRead || trustedGroup;
  const backend = jobs.description ? jobs.description() : null;
  const archiveOnly = backend?.kind === 'native-worker-archive-v1';
  const native = backend?.kind === 'native-worker-mcp-v1' || archiveOnly;
  if (shared && backend && !native) throw new Error('WORKSPACE_TRUST_BACKEND_UNSUPPORTED');
  const buildEnabled = builds && !workspace.publicReadOnly && workspace.buildProfiles?.length;
  const hardwareEnabled = hardware && !workspace.publicReadOnly && !!workspace.hardwareTests;
  const buildJob = id => buildEnabled && id.startsWith('build-');
  const hwJob = id => hardwareEnabled && id.startsWith('hw-');
  const jobPermission = (buildEnabled || hardwareEnabled) ? 'build-jobs' : 'shell';
  const shellEnabled = w => {
    if (!commandPolicy(w).enabled) throw new Error('PERMISSION_DENIED: commands disabled for this workspace');
  };
  const buildOutput = async (w, jobId, options) => {
    const result = await builds.output(w, jobId, options);
    builds.requestFor(await active(), jobId);
    return result;
  };
  const server = new McpServer({ name: 'localbridge-linux', version: VERSION }, {
    instructions: agent.instructions(workspace, { workerPrototype: !!backend && !native, workerNative: native }),
    maxToolInputElements: MAX_TOOL_INPUT_ELEMENTS
  });
  const tools = new Map();
  function tool(name, description, inputSchema, action, permission = 'read') {
    if (groupRead && !GROUP_READ_TOOLS.has(name)) return;
    if (trustedGroup && !['connection_info', 'workspace_info', 'list_directory', 'read_file', 'write_file', 'create_directory'].includes(name)) return;
    // Phase 0: expose MCP tool annotations so clients can warn before destructive / open-world calls.
    const annotations = agent.annotations(permission, name);
    const input = z.object(describeInputs(name, inputSchema)).strict();
    const output = outputSchema(name);
    const invoke = async (args, { requestId } = {}) => {
      const started = Date.now();
      let began = false, actionCompleted = false, release, jobId;
      try {
        await audit.record({ event: 'tool.requested', workspaceId: workspace.id, tool: name, requestId });
        began = true;
        if (backend) release = jobs.beginOperation();
        const w = await active();
        if (!w || !w.enabled || (permission === 'write' && !w.write) || (permission === 'shell' && !commandPolicy(w).enabled) ||
            (permission === 'desktop' && !w.desktop)) throw new Error('PERMISSION_DENIED');
        // Worker actions validate identity themselves; connection_info still needs a fresh handshake.
        if ((!backend && permission === 'shell') || name === 'connection_info') await jobs.prepare(w);
        const scope = shared ? await (verifySharedWorkspace ? verifySharedWorkspace(w) : jobs.sharedWorkspaceScope(w)) : null;
        if (shared && !scope) throw new Error('PERMISSION_DENIED');
        const result = await action(args, w, scope);
        actionCompleted = true;
        if (shared && (!await (verifySharedWorkspace ? verifySharedWorkspace(w) : jobs.sharedWorkspaceScope(w)) || !await active().catch(() => null)))
          throw new Error('WORKSPACE_TRUST_REVOKED');
        jobId = typeof result?.jobId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(result.jobId) ? result.jobId : null;
        await audit.record({ event: 'tool.ok', workspaceId: workspace.id, tool: name, requestId, jobId, ms: Date.now() - started });
        if (native && !await active().catch(() => null)) return agent.errorResult('PERMISSION_DENIED', { actionMayHaveCompleted: !annotations.readOnlyHint });
        if (result && result.__image) return { content: [{ type: 'image', data: result.__image.data, mimeType: result.__image.mimeType },
          { type: 'text', text: JSON.stringify(result.metadata || {}) }] };
        // Decorate only the live response, never persist a stale deadline in job archives.
        const visible = ACCESS_WINDOW_TOOLS.includes(name) ? { ...result, accessWindow: getAccessWindow(w) } : result;
        return { content: [{ type: 'text', text: JSON.stringify(visible) }], structuredContent: visible };
      } catch (e) {
        if (!began) return agent.errorResult('AUDIT_UNAVAILABLE: request not executed', { actionMayHaveCompleted: false });
        const uncertain = !annotations.readOnlyHint && !['PERMISSION_DENIED', 'STALE_FILE', 'STALE_CONFIG', 'JOB_NOT_FOUND', 'JOB_ARCHIVE_', 'JOB_INTERRUPTED', 'BUSY', 'INVALID_', 'DESKTOP_NOT_ACQUIRED',
          'DESKTOP_LEASE_EXPIRED', 'STALE_REF', 'OUTSIDE_LEASE', 'PASSWORD_FIELD', 'NOT_EDITABLE', 'NO_ACTION', 'DISABLED', 'DESKTOP_UNAVAILABLE',
          'NOT_ACCESSIBLE', 'NO_X11_WINDOW', 'TARGET_CHANGED', 'NO_SCREENSHOT', 'GEOMETRY_CHANGED', 'OUT_OF_BOUNDS', 'KEY_UNAVAILABLE',
          'WAIT_TIMEOUT', 'AMBIGUOUS', 'CAPTURE_'].some(x => String(e.message || '').startsWith(x));
        const auditFailure = async () => {
          let details;
          if (native && name === 'run_command' && await active().catch(() => null))
            details = jobId ? { jobId } : e.details;
          return agent.errorResult('AUDIT_UNAVAILABLE: inspect state before retrying', { actionMayHaveCompleted: !annotations.readOnlyHint, details });
        };
        try { await audit.record({ event: 'tool.error', workspaceId: workspace.id, tool: name, requestId, outcome: uncertain ? 'inspect_state' : 'rejected' }); }
        catch { return auditFailure(); }
        if (actionCompleted && e.message === 'WORKSPACE_TRUST_REVOKED')
          return agent.errorResult('PERMISSION_DENIED', { actionMayHaveCompleted: !annotations.readOnlyHint });
        if (actionCompleted) return auditFailure();
        return backend ? jobs.errorResult(e, annotations.readOnlyHint)
          : agent.errorResult(e.message || 'TOOL_ERROR', { readOnly: annotations.readOnlyHint, details: e.details });
      } finally { release?.(); }
    };
    const registered = server.registerTool(name, { description, inputSchema: input, outputSchema: output, annotations }, invoke);
    tools.set(name, { description, input, output, annotations, invoke, registered });
  }
  tool('connection_info', 'Read first: runtime identity, accessWindow close-time budget, limits, errorContract and command recovery. Save progress when endingSoon. Distinguish tool errors from executed commands with nonzero exit codes.', {}, (_a, w) => ({ version: VERSION, transport: 'streamable-http', sessionIdleSeconds: 1800,
    runtimeInstanceId, agentExperienceVersion: 9, buildInfo, commandPersistence: native ? 'worker-native' : backend ? 'worker-prototype' : 'memory',
    commandRecovery: describeCommandRecovery({ workerPrototype: !!backend,
      explicitMaintenanceHandoff: backend?.explicitMaintenanceHandoff ?? false,
      executionRuntimeInstanceId: backend ? backend.workerRuntimeInstanceId : runtimeInstanceId,
      commandsEnabled: archiveOnly ? false : commandPolicy(w).enabled, archiveEnabled: !!jobs.archive, archiveAvailable: jobs.archive?.available === true }),
    ...(backend ? { commandBackend: backend } : {}), jobOwnership: 'workspace', interactiveShell: false,
    errorContract: { toolFailure: 'isError=true with structuredContent.error; also serialized in content[1]',
      domainCode: 'error.code', category: 'error.category', recovery: 'error.recovery',
      commandFailure: 'A command can return normally with completed=true and success=false; inspect exitCode/reason/logs.',
      transportFailure: 'No tool result was received. Reconnect and inspect state; never assume a command was not started.' },
    resultArchive: { enabled: !!jobs.archive, available: jobs.archive?.available === true,
      unavailableCode: jobs.archive && !jobs.archive.available ? jobs.archive.unavailableCode || 'JOB_ARCHIVE_UNAVAILABLE' : null,
      ...(jobs.archive ? { ...jobs.archive.limits, maxLogPageBytes: 65536, logCapacityBytes: jobs.archive.limits.perJobBytes - jobs.archive.metaReserve } : {}),
      processSurvivesRestart: false, automaticReplay: false },
    agentWorkflow: ['Inspect workspace_info and project instructions', 'Search and read relevant files', 'Edit using the latest SHA-256 version', 'Run commands and poll jobId to completion', 'Report actual exit code, changes and remaining issues'],
    shellAvailable: archiveOnly ? false : commandPolicy(w).enabled, commandsAvailable: archiveOnly ? false : commandPolicy(w).enabled,
    commandsEnabled: archiveOnly ? false : commandPolicy(w).enabled, hostShellAllowed: archiveOnly ? false : commandPolicy(w).host, commandMode: archiveOnly ? 'disabled' : commandPolicy(w).mode,
    gitAvailable: !shared, desktopAvailable: archiveOnly ? false : w.desktop, commandLimits: { maxRunning: LIMITS.maxRunning, maxTimeoutSeconds: LIMITS.maxTimeoutSeconds,
      maxWaitMs: 10000, outputTailChars: LIMITS.maxOutputChars, outputHeadChars: 4096 },
    recovery: 'Commands belong to the workspace and survive session changes; after reconnecting use list_commands and get_command_output to check previous jobs instead of re-running them. The desktop lease belongs to this MCP session and ends when it closes or expires. Never replay an uncertain write, command or UI action; inspect state first.' }));
  tool('workspace_info', 'Read before coding: file paths and sandbox command cwd share this configured workspace root. Files there persist across independent tool calls and sessions; sandbox /tmp is private per command. Permissions describe technical capability, not authorization for an unrelated user task.', {}, (_a, w) => ({
    id: w.id, name: w.name, root: w.root, pathConvention: 'workspace-relative; use "." for root',
    ...(buildEnabled ? { buildProfiles: (w.buildProfiles ?? []).map(p => ({ id: p.id, target: p.target, actions: Object.keys(p.actions) })) } : {}),
    ...(hardwareEnabled && w.hardwareTests ? { hardwareTests: {
      execution: w.hardwareTests.execution,
      capabilities: hardware.capabilities(w),
      devices: w.hardwareTests.devices.map(d => ({ id: d.id, kind: d.kind, lockGroup: d.lockGroup, nodeName: d.nodeName })),
      scenarios: w.hardwareTests.scenarios.map(s => ({ id: s.id, kind: s.kind })),
      grants: w.hardwareTests.grants.map(g => ({ id: g.id, deviceId: g.deviceId, scenarioId: g.scenarioId, expiresAt: g.expiresAt }))
    } } : {}),
    read: true, write: archiveOnly ? false : w.write, commands: archiveOnly ? false : commandPolicy(w).enabled, shell: archiveOnly ? false : w.shell, commandMode: archiveOnly ? 'disabled' : commandPolicy(w).mode,
    commandsEnabled: archiveOnly ? false : commandPolicy(w).enabled, hostShellAllowed: archiveOnly ? false : commandPolicy(w).host,
    developmentContext: { workspaceId: w.id, projectPath: '.', commandCwd: '.', filesPersistAcrossCalls: true,
      filesPersistAcrossSessions: true, fileToolsAndSandboxShareRoot: commandPolicy(w).mode === 'sandbox',
      taskBoundary: 'Configured workspace/token; a subdirectory alone does not further restrict authorized Bash.',
      requiresTaskAuthorization: true },
    persistentScratchPath: '.localbridge-tasks', scratchPathAllocated: false,
    scratchPolicy: 'Suggested workspace-relative parent only; create a unique task subdirectory using write_file(createParents=true). No directory is created, reserved, or automatically cleaned by this field.',
    ephemeralPaths: commandPolicy(w).mode === 'sandbox' ? ['/tmp', '/dev/shm'] : [],
    legacyConfig: w.legacyConfig === true, desktop: w.desktop, git: !shared,
    commandSandbox: { available: !!findBwrap(), active: commandPolicy(w).mode === 'sandbox',
      scope: commandPolicy(w).host ? 'host Bash as the service Linux user; no bubblewrap' : 'workspace writable; host read-only except hidden credential directories; network shared',
      fileWriteSwitchConstrainsShell: false, fileToolProtectionConstrainsShell: false, gitReadOnlyConstrainsShell: false,
      temporaryFiles: commandPolicy(w).host ? 'host filesystem' : 'private /tmp and /dev/shm for each command',
      backgroundProcesses: 'Keep the main process in the foreground; remaining process-group members are cleaned up when the job exits.',
      realDevicePassthrough: commandPolicy(w).host },
    parallelism: { maxRunningCommands: LIMITS.maxRunning, sharedAcrossAgents: true, edits: 'Read fresh versions and coordinate edits to the same file' }
  }));
  tool('list_directory', 'List safe directory entries with pagination.', { path: z.string().default('.'), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(500).default(200) },
    (a, w) => {
      if (trustedGroup && a.path !== '.') throw new Error('PATH_DENIED: trusted-group listing is root-level');
      return files.listDirectory(w.root, a.path, a);
    });
  tool('find_files', 'Bounded glob file search; excludes protected paths, common dependencies and build outputs.', {
    path: z.string().default('.'), patterns: z.array(z.string()).min(1).max(20), maxResults: z.number().int().min(1).max(1000).default(200), maxDepth: z.number().int().min(0).max(40).default(20), respectGitignore: z.boolean().default(true)
  }, (a, w) => search.findFiles(w.root, a));
  tool('search_files', 'Bounded text search with line numbers, preserving BOM like read_file. Literal by default; isRegex=true uses a JavaScript regex run with a time limit. Honors .gitignore unless respectGitignore=false.', {
    path: z.string().default('.'), pattern: z.string().min(1).max(1000), include: z.array(z.string()).min(1).max(20).default(['**/*']),
    caseSensitive: z.boolean().default(false), isRegex: z.boolean().default(false), respectGitignore: z.boolean().default(true), contextLines: z.number().int().min(0).max(3).default(0),
    maxResults: z.number().int().min(1).max(500).default(100), maxDepth: z.number().int().min(0).max(40).default(20)
  }, (a, w) => search.searchFiles(w.root, a));
  tool('git_status', 'Read-only Git working-tree status of the same project used by file tools and run_command.cwd. No hooks. GIT_ERROR may mean this directory is not a repository; do not initialize one unless authorized.', {
    path: z.string().default('.')
  }, (a, w) => git.gitStatus(w.root, a));
  tool('git_diff', 'Read-only bounded Git diff; external diff and textconv are disabled. diffEmpty (and legacy clean) means only this selected diff is empty; use git_status for repository cleanliness including untracked files.', {
    path: z.string().default('.'), file: z.string().optional(), staged: z.boolean().default(false)
  }, (a, w) => git.gitDiff(w.root, a));
  tool('read_file', 'Read workspace-relative UTF-8 text, preserving BOM and line endings. version covers the whole file and is required for editing. On ENOENT inspect the parent directory; never assume the client sandbox is this device.', {
    path: z.string(), startLine: z.number().int().min(1).default(1), endLine: z.number().int().min(1).optional(),
    maxBytes: z.number().int().min(1).max(524288).default(524288)
  }, (a, w, scope) => trustedGroup ? files.readSharedFile(scope, a.path, a) : files.readFile(w.root, a.path, a));
  if (!archiveOnly) {
  tool('write_file', trustedGroup ? 'Create one new root-level text file with expectedVersion=new. Existing names are preserved.' : 'Create or replace one file in this workspace; it is visible to later file, sandbox command and Git calls. Existing file needs its latest sha256 version; new file needs expectedVersion=new. On STALE_FILE read again and reconcile.', {
    path: z.string(), content: z.string(), expectedVersion: trustedGroup ? z.literal('new') : z.string(),
    createParents: trustedGroup ? z.literal(false).optional() : z.boolean().default(false)
  }, (a, w, scope) => trustedGroup ? files.writeSharedFile(scope, a.path, a.content, a.expectedVersion, a) :
      files.writeFile(w.root, a.path, a.content, a.expectedVersion, { createParents: a.createParents }), 'write');
  if (trustedGroup) tool('create_directory', 'Create one root-level directory with the workspace group and default ACL.',
    { path: z.string() }, (a, _w, scope) => files.createSharedDirectory(scope, a.path), 'write');
  tool('apply_patch', 'Apply exact text replacements using the latest file version. Each oldText must occur exactly once. dryRun=true previews without writing; false writes. On STALE_FILE re-read; on PATCH_CONFLICT inspect the exact anchor and whitespace.', {
    path: z.string(), expectedVersion: z.string(), hunks: z.array(z.object({
      oldText: z.string().describe('Nonempty exact anchor including original whitespace and line endings; must occur exactly once.'),
      newText: z.string().describe('Replacement text; empty string deletes the matched anchor.')
    }).strict()).min(1).max(50), dryRun: z.boolean().default(false)
  }, (a, w) => files.applyPatch(w.root, a.path, a.expectedVersion, a.hunks, { dryRun: a.dryRun }), 'write');
  }
  // Phase 1: Skills are read-only instruction folders (NOT callable MCP tools).
  tool('list_skills', 'Discover installed Skills and their directory and SKILL.md path on the connected host. Skills are folders of instructions and resources, NOT MCP tools: read the returned SKILL.md, then any referenced files, and follow its guidance; do not invoke the Skill name as a tool. Read-only: does not execute, install or modify anything.', {},
    (_a, w) => { const dir = skills.defaultGlobalSkillsDir(); const listing = skills.listSkills(dir, w.root); return { directory: listing.directory, enabled: listing.enabled, count: listing.skills.length, skills: listing.skills }; });
  tool('get_skill', "Read a Skill's instruction file or another file inside its folder. Path traversal is refused. Read-only.", {
    name: z.string().min(1).max(120), file: z.string().max(260).optional().describe('Relative path inside the skill folder; defaults to its SKILL.md / skill.md.')
  }, (a, w) => { const dir = skills.defaultGlobalSkillsDir(); return skills.readSkillFile(dir, w.root, a.name, a.file || 'SKILL.md'); });
  // Command tools are advertised when commands are enabled; later revocation is enforced per call and by the watchdog.
  if (!archiveOnly && commandPolicy(workspace).enabled) {
  tool('run_command', 'Start one non-interactive Bash job; optionally wait up to waitMs for completion in this call. Requires commands=true. Local shell=false enforces bubblewrap; shell=true runs on the host as the service user. Remote arguments cannot switch modes. Check completed/success; a nonzero exitCode is an executed command failure, not a parameter error. Poll the same jobId if running, never re-submit to wait. ' + (native ? 'Native Worker jobs survive MCP session changes within the original authorization.' : backend ? 'Experimental local worker: only explicit local maintenance handoff preserves jobs across controller changes, within the original deadline; stop/panic/expiry/revocation still terminate them.' : 'Jobs survive MCP sessions, not service restart.'), {
    command: z.string().min(1).max(LIMITS.maxCommandChars), cwd: z.string().default('.'), allowUnsandboxed: z.boolean().default(false).describe('Deprecated compatibility field; cannot override locally configured sandbox/host mode.'),
    timeoutSeconds: z.number().int().min(1).max(LIMITS.maxTimeoutSeconds).default(LIMITS.defaultTimeoutSeconds),
    waitMs: z.number().int().min(0).max(10000).default(0)
  }, (a, w) => jobs.run(w, a.command, a), 'shell');
  }
  if (buildEnabled) tool('run_build', 'Submit a locally configured build profile action. Use workspace_info to find profiles. Poll the same jobId with get_command_output.',
    buildInput, async (args, w) => {
      const result = await builds.submit(w, args, active);
      builds.requestFor(await active(), result.jobId);
      return result;
    }, 'build');
  if (hardwareEnabled) tool('run_hardware_test', 'Submit a locally granted hardware test through the isolated V4L2 boundary. Use workspace_info to inspect grants. Poll the same jobId with get_command_output.',
    hardwareTestInput, (args, w) => hardware.submit(w, args, active), 'hardware');
  if (archiveOnly || commandPolicy(workspace).enabled || buildEnabled || hardwareEnabled) {
  tool('get_command_output', 'Status and bounded output views of a workspace job. waitMs waits without replay. When resultArchive is enabled, logOffset requests a UTF-8 byte page of the merged log; continue with archivedLog.nextOffset. Confirmed archived results remain queryable after restart; an unconfirmed result returns JOB_INTERRUPTED.', {
    jobId: z.string().min(1).max(80), tailChars: z.number().int().min(0).max(LIMITS.maxOutputChars).default(LIMITS.maxOutputChars),
    headChars: z.number().int().min(0).max(4096).optional(), waitMs: z.number().int().min(0).max(10000).default(0),
    logOffset: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(), logBytes: z.number().int().min(4).max(65536).optional()
  }, (a, w) => {
    if (buildJob(a.jobId)) return buildOutput(w, a.jobId, a);
    if (hwJob(a.jobId)) return hardware.output(w, a.jobId, a, active);
    if (!archiveOnly) shellEnabled(w);
    return jobs.getOutput(w, a.jobId, a);
  }, archiveOnly ? 'read' : jobPermission);
  if (!archiveOnly) {
  tool('cancel_command', 'Request termination of a command of this workspace (SIGTERM, then SIGKILL after 3 seconds). Check get_command_output afterwards.', {
    jobId: z.string().min(1).max(80)
  }, (a, w) => {
    if (buildJob(a.jobId)) return builds.cancel(w, a.jobId);
    if (hwJob(a.jobId)) return hardware.cancel(w, a.jobId);
    shellEnabled(w);
    return jobs.cancel(w.id, a.jobId, w.root);
  }, jobPermission);
  }
  tool('list_commands', 'List command jobs of this workspace (running first, then recently finished) with jobId, status, exitCode, reason and elapsed time; no output text. Use it to recover jobIds after a reconnect or session reset.', {},
    async (_a, w) => {
      if (backend) return jobs.listResult(w);
      const command = commandPolicy(w).enabled;
      if (!command && !(buildEnabled && w.buildProfiles?.length) && !(hardwareEnabled && w.hardwareTests)) shellEnabled(w);
      if (command && (buildEnabled || hardwareEnabled)) await jobs.prepare(w);
      const list = [...(command ? jobs.list(w.id, w.root) : []), ...(buildEnabled ? builds.list(w) : []), ...(hardwareEnabled ? hardware.list(w) : [])];
      return { count: list.length, jobs: list, incompleteArchivedJobIds: command ? jobs.incomplete(w) : [] };
    }, archiveOnly ? 'read' : jobPermission);
  }
  // Desktop tools (AT-SPI elements of GTK apps + X11 screen input). Same advertise-at-start / enforce-per-call rule as shell.
  if (!archiveOnly && workspace.desktop) {
  const ref = z.number().int().min(1).max(2 ** 31);
  tool('desktop_list_windows', 'List top-level windows on the board screen: windowId (X11, for screen tools), windowRef (AT-SPI, null if the app is not accessible), app, pid, title, active, minimized, bounds, accessible.', {},
    () => desktop.listWindows(), 'desktop');
  tool('desktop_acquire', 'Take exclusive control of one window by windowRef or windowId (exactly one) and bring it to the front. Lease renewed by each use, released after 5 idle minutes, on desktop_release or session close. A notice is shown on the board screen. Only this window can be used.', {
    windowRef: ref.optional(), windowId: z.string().regex(/^\d{1,10}$/).optional()
  }, (a, w) => desktop.acquire(owner, w, { windowRef: a.windowRef, windowId: a.windowId }), 'desktop');
  tool('desktop_release', 'Release the desktop lease held by this session.', {}, () => desktop.release(owner, 'released'), 'desktop');
  tool('uia_dump_tree', 'Accessibility tree of the acquired window (or of subtree ref): ref, depth, role, name, states, actions, screen bounds, short text. Password fields are marked and never read.', {
    ref: ref.optional(), maxDepth: z.number().int().min(0).max(12).default(6), maxNodes: z.number().int().min(1).max(1000).default(300),
    showingOnly: z.boolean().default(false).describe('skip hidden widgets (much faster; open menus/popovers appear after they are shown)')
  }, a => desktop.op(owner, 'dump', a), 'desktop');
  tool('uia_find_elements', 'Find elements in the acquired window by exact name, case-insensitive nameContains and/or AT-SPI role (e.g. "push button", "text", "menu item", "check box").', {
    name: z.string().max(200).optional(), nameContains: z.string().min(1).max(200).optional(), role: z.string().min(1).max(40).optional(),
    maxResults: z.number().int().min(1).max(100).default(20), maxNodes: z.number().int().min(1).max(5000).default(3000),
    showingOnly: z.boolean().default(false)
  }, a => desktop.op(owner, 'find', a), 'desktop');
  tool('uia_invoke', 'Perform an accessibility action on an element of the acquired window: the named action, else the default (click/press/activate/toggle). Use it for buttons, menu items and check boxes. Refs are revalidated; STALE_REF means dump again. After an uncertain result inspect the window; never replay blindly.', {
    ref, action: z.string().min(1).max(40).optional()
  }, a => desktop.op(owner, 'invoke', a), 'desktop');
  tool('uia_set_value', 'Replace the entire text of an editable element (not password fields), up to 10000 characters.', {
    ref, value: z.string().max(10000)
  }, a => desktop.op(owner, 'set_value', a), 'desktop');
  tool('uia_read_text', 'Read the text of an element (Text interface, else its name), up to 65536 characters. Password fields are refused.', {
    ref, maxChars: z.number().int().min(1).max(65536).default(65536)
  }, a => desktop.op(owner, 'read_text', a), 'desktop');
  tool('uia_focus', 'Move keyboard focus to an element of the acquired window.', { ref }, a => desktop.op(owner, 'focus', a), 'desktop');
  const coord = z.number().int().min(0).max(4095);
  const KEYS = ['CTRL', 'ALT', 'SHIFT', 'META', 'ENTER', 'TAB', 'ESC', 'SPACE', 'BACKSPACE', 'DELETE', 'LEFT', 'UP', 'RIGHT', 'DOWN',
    'HOME', 'END', 'PAGEUP', 'PAGEDOWN', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), ...Array.from({ length: 12 }, (_, i) => 'F' + (i + 1))];
  tool('desktop_screenshot', 'Screenshot of the acquired window (must be focused; refused with SCREEN_LOCKED while the board screen is locked). Returns the image plus width/height; all pointer coordinates are pixels relative to its top-left corner.', {
    format: z.enum(['png', 'jpeg']).default('png')
  }, a => desktop.screenshot(owner, a.format), 'desktop');
  tool('desktop_wait_window', 'Wait for a window with this exact title (default: same process as the acquired window) to appear, move the lease to it and return its screenshot. Use after an action that opens a dialog; the action is never repeated.', {
    title: z.string().min(1).max(200), pid: z.number().int().min(1).optional(), timeoutMs: z.number().int().min(100).max(10000).default(5000)
  }, (a, w) => desktop.waitWindow(owner, w, a), 'desktop');
  tool('desktop_move', 'Move the pointer to x,y of the latest screenshot.', { x: coord, y: coord },
    a => desktop.xop(owner, 'move', a), 'desktop');
  tool('desktop_click', 'Click at x,y of the latest screenshot (left/right, single/double).', {
    x: coord, y: coord, button: z.enum(['left', 'right']).default('left'), count: z.number().int().min(1).max(2).default(1)
  }, a => desktop.xop(owner, 'click', a), 'desktop');
  tool('desktop_drag', 'Drag with the left button between two points of the latest screenshot. The button is always released.', {
    startX: coord, startY: coord, endX: coord, endY: coord, durationMs: z.number().int().min(100).max(3000).default(700)
  }, a => desktop.xop(owner, 'drag', a), 'desktop');
  tool('desktop_scroll', 'Scroll the wheel at x,y of the latest screenshot; positive ticks scroll up, negative down.', {
    x: coord, y: coord, ticks: z.number().int().min(-10).max(10).refine(v => v !== 0, 'ticks must not be 0')
  }, a => desktop.xop(owner, 'scroll', a), 'desktop');
  tool('desktop_type_text', 'Type text (1-200 characters, Unicode) into the focused control of the acquired window. Stops with FOCUS_LOST if focus moves.', {
    text: z.string().min(1).max(200)
  }, a => desktop.xop(owner, 'type_text', a), 'desktop');
  tool('desktop_press_keys', 'Press a key combination (1-4 keys, e.g. ["CTRL","S"]): pressed in order, released in reverse. Desktop shortcuts that act outside the window (META, CTRL+ALT+..., ALT+TAB/ESC/F1/F2) are refused with HOTKEY_BLOCKED.', {
    keys: z.array(z.enum(KEYS)).min(1).max(4)
  }, a => desktop.xop(owner, 'press_keys', a), 'desktop');
  }
  if (allowLinux && !workspace.publicReadOnly && (workspace.linuxObservation || workspace.hardwareTests)) {
    registerLinuxTools((name, description, input, action) => tool(name, description, input, async (args, current) => {
      if (current.publicReadOnly || (!current.linuxObservation && !current.hardwareTests))
        throw new Error('PERMISSION_DENIED: Linux observation is not granted');
      const policy = JSON.stringify([current.linuxObservation ?? null, current.hardwareTests ?? null]);
      const result = await action(args, current);
      const latest = await active();
      if (latest?.publicReadOnly || JSON.stringify([latest?.linuxObservation ?? null, latest?.hardwareTests ?? null]) !== policy)
        throw new Error('PERMISSION_DENIED: Linux observation grants changed during the request');
      return result;
    }), workspace.linuxObservation, {
      hardwareCapabilities: hardwareEnabled ? current => hardware.capabilities(current) : null
    });
  }
  installToolCalls(server, tools, { audit, workspaceId: workspace.id, runtimeInstanceId });
  return server;
}
function createApp({ configPath, audit, maxSessions = 24, publicGuard = null, codingGuard = null, publicIngress = false, desktopHelper = null, desktopLeaseMs,
  getServiceDeadline = () => null, verifyWorkspace = null, verifySharedWorkspace = null,
  archiveDirectory = null, archiveOptions, commandBackend = null, hardwareAdapterFactory = null } = {}) {
  if (!audit) throw new Error('AUDIT_REQUIRED');
  const allowLinux = process.platform === 'linux' && !publicGuard && !codingGuard && !publicIngress && !commandBackend;
  const workerBackend = commandBackend && require('./worker-mcp.cjs');
  const nativeArchive = commandBackend ? workerBackend.isNativeClosedArchiveBackend(commandBackend) : false;
  const native = commandBackend ? (workerBackend.isNativeBackend(commandBackend) || nativeArchive) : false;
  if (commandBackend && ((!workerBackend.isPrototypeBackend(commandBackend) && !native) || archiveDirectory || publicGuard || codingGuard ||
      publicIngress || configPath !== commandBackend.configPath)) throw new Error('WORKER_BACKEND_OPT_IN_INVALID');
  if (typeof getServiceDeadline !== 'function') throw new Error('ACCESS_WINDOW_INVALID');
  // An opt-in, pinned sandbox window. Never relax the existing public read-only guard.
  // Copy primitives so changing the caller's descriptor cannot move its boundary.
  let codingAllowed = () => true, codingOpen = () => true, codingDeadline = null;
  if (codingGuard !== null) {
    const { id, root, token, deadline, signal } = codingGuard;
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id || '') || !path.isAbsolute(root || '') ||
        !/^[a-f0-9]{64}$/.test(token || '') || !Number.isSafeInteger(deadline) ||
        deadline <= Date.now() || deadline - Date.now() > 1800000 || !(signal instanceof AbortSignal))
      throw new Error('CODING_GUARD_INVALID');
    codingDeadline = deadline;
    codingOpen = () => !signal.aborted && Date.now() < deadline;
    codingAllowed = w => codingOpen() && w && w.enabled && w.id === id && w.root === root && w.token === token &&
      w.write === true && w.commands === true && w.shell === false && w.desktop === false && !w.publicReadOnly;
  }
  const publicDeadline = publicGuard?.deadline ?? null;
  const getAccessWindow = w => accessWindow([getServiceDeadline(), native ? commandBackend.deadline : null, codingDeadline, publicDeadline,
    w.publicReadOnly ? Date.parse(w.expiresAt) : null].filter(value => value !== null));
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => req.headers.origin ? res.status(403).json({ error: 'BROWSER_ORIGIN_DENIED' }) : next());
  const parseJsonBody = express.json({ limit: '5mb' });
  const sessions = new Map();
  const runtimeInstanceId = crypto.randomUUID();
  let initializing = 0;
  const archive = archiveDirectory ? new JobArchive(archiveDirectory, archiveOptions) : null;
  const jobs = commandBackend || new Jobs((event, job) => {
    const outcome = event === 'command.finished' ? (job.reason || (job.signal ? 'signal_' + job.signal : 'exit_' + job.exitCode)) : null;
    audit.record({ event, workspaceId: job.workspaceId, tool: 'run_command', jobId: job.id, outcome, ms: job.endedAt ? job.endedAt - job.startedAt : null }).catch(() => {});
  }, { archive, runtimeInstanceId, snapshotValidator: s => outputSchema('get_command_output').safeParse(s).success,
    beforeSpawn: workspace => {
      if (!codingOpen() || closing || (verifyWorkspace && !verifyWorkspace(workspace)))
        throw new Error('PERMISSION_DENIED: workspace unavailable');
    } });
  if (!commandBackend) jobs.ready = archive ? loadConfig(configPath).then(list => archive.initialize(list.map(w => w.root))).catch(e => {
    archive.available = false;
    archive.unavailableCode = /^JOB_ARCHIVE_[A-Z_]+$/.test(e.message) ? e.message : 'JOB_ARCHIVE_UNAVAILABLE';
  }) : Promise.resolve();
  const desktop = new DesktopManager({ helper: desktopHelper || new DesktopHelper(), audit, leaseMs: desktopLeaseMs });
  const stillAllowed = w => w.enabled && codingAllowed(w) && (!w.publicReadOnly || Date.parse(w.expiresAt) > Date.now()) && (!publicGuard || Date.now() < publicGuard.deadline);
  // Revocation must stop running commands and end desktop control, not only refuse new calls.
  let watching = false, closing = false;
  const builds = allowLinux ? new BuildJobs((event, job) => {
    audit.record({ event, workspaceId: job.workspaceId, tool: 'run_build', jobId: job.id }).catch(() => {});
  }, { runtimeInstanceId, protectedPaths: [configPath, audit.file, archiveDirectory].filter(Boolean),
    beforeSpawn: () => { if (closing) throw new Error('PERMISSION_DENIED: service is closing'); } }) : null;
  const hardware = allowLinux ? new HardwareTestJobs((event, job) => {
    audit.record({ event, workspaceId: job.workspaceId, tool: 'run_hardware_test', jobId: job.id, outcome: job.outcome ?? null, reason: job.reason ?? null }).catch(() => {});
  }, { runtimeInstanceId, adapterFactory: hardwareAdapterFactory,
    beforeSpawn: () => { if (closing) throw new Error('PERMISSION_DENIED: service is closing'); } }) : null;
  const watchdog = setInterval(async () => {
    // The opt-in worker independently enforces its pinned config/deadline, even with no controller.
    if (commandBackend) return;
    if (watching || (!jobs.hasRunning() && !builds?.jobs.hasRunning() && !hardware?.hasRunning() && !desktop.lease)) return;
    watching = true;
    try {
      let list = null;
      try { list = await loadConfig(configPath, { allowSharedWorkspace: !!verifySharedWorkspace || native && !nativeArchive }); } catch { list = null; }
      for (const job of jobs.running()) {
        const w = list && list.find(x => x.id === job.workspaceId);
        const allowed = w && w.enabled && codingAllowed(w) && commandPolicy(w).enabled && w.root === job.workspaceRoot &&
          commandPolicy(w).mode === job.executionMode && (!w.publicReadOnly || Date.parse(w.expiresAt) > Date.now()) &&
          (!publicGuard || Date.now() < publicGuard.deadline);
        if (!allowed) jobs.kill(job, 'revoked');
      }
      builds?.enforce(list);
      await hardware?.enforce(list);
      await desktop.enforce(list, w => w.desktop && stillAllowed(w));
    } finally { watching = false; }
  }, 3000);
  watchdog.unref?.();
  const currentWorkspace = async token => {
    if (closing) return null;
    const list = await loadConfig(configPath, { allowSharedWorkspace: !!verifySharedWorkspace || native && !nativeArchive });
    if (codingGuard && list.length !== 1) return null;
    const w = matchWorkspace(list, token);
    if (commandBackend && !(await commandBackend.allows(w, list))) return null;
    if (!codingAllowed(w) || (w && verifyWorkspace && !verifyWorkspace(w))) return null;
    // A later root edit must not expose the new private archive through file tools or shell.
    if (w && archive?.overlaps(w.root)) return null;
    // A public process must never silently become a private/write-enabled process after a config edit.
    if (publicGuard && (!w || w.id !== publicGuard.id || w.root !== publicGuard.root ||
        !w.publicReadOnly || w.write || commandPolicy(w).enabled || w.shell || w.desktop || Date.now() >= publicGuard.deadline ||
        Date.parse(w.expiresAt) > publicGuard.deadline)) return null;
    return w;
  };
  async function closeSession(id) {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    // Commands are workspace-scoped and deliberately NOT killed here: session churn (idle prune,
    // LRU eviction, client reconnects) must not interrupt running builds. The desktop lease is
    // still session-bound and is released below.
    await desktop.release(session.owner, 'session_closed');
    await session.transport.close().catch(() => {});
    await session.server.close().catch(() => {});
  }
  const pruner = setInterval(() => {
    if (!commandBackend) jobs.prune();
    builds?.prune();
    if (archive?.available) { try { archive.cleanup(); } catch { archive.available = false; } }
    for (const [id, session] of sessions) if (!session.inFlight && Date.now() - session.lastActive > 30 * 60 * 1000) void closeSession(id);
  }, 60000);
  pruner.unref?.();
  app.get('/healthz', async (req, res) => {
    if (nativeArchive) {
      try {
        await commandBackend.checkWorkspace(commandBackend.workspace);
        commandBackend.assertOpen();
      } catch { return res.status(503).json({ service: 'LocalBridge-Linux', version: VERSION, status: 'archive-unavailable' }); }
      const challenge = req.headers['x-localbridge-ingress-challenge'];
      const proof = /^[a-f0-9]{64}$/.test(challenge || '') ? require('./worker-product-wire.cjs').ingressProof(
        commandBackend.workspace, challenge, commandBackend.workerRuntimeInstanceId, 'closed', 'archive') : undefined;
      return res.set('Cache-Control', 'no-store').json({ service: 'LocalBridge-Linux', version: VERSION,
        status: 'read-only-archive', ...(proof ? { proof } : {}) });
    }
    if (native) {
      try {
        await commandBackend.checkWorkspace(commandBackend.workspace);
        await commandBackend.info({ requestTimeoutMs: 1000 });
        commandBackend.assertOpen();
      } catch { return res.status(503).json({ service: 'LocalBridge-Linux', version: VERSION, status: 'worker-unavailable' }); }
    }
    const challenge = req.headers['x-localbridge-ingress-challenge'];
    const binding = native && /^[a-f0-9]{64}$/.test(challenge || '') ? commandBackend.description() : null;
    const proof = binding ? require('./worker-product-wire.cjs').ingressProof(commandBackend.workspace, challenge,
      binding.workerRuntimeInstanceId, binding.workerGenerationId, runtimeInstanceId) : undefined;
    return res.set('Cache-Control', 'no-store').json({ service: 'LocalBridge-Linux', version: VERSION, status: 'development',
      ...(proof ? { proof } : {}) });
  });
  app.all('/mcp/:token', async (req, res, next) => {
    try {
      const w = await currentWorkspace(req.params.token);
      if (!w) return res.status(404).json({ error: 'NOT_FOUND' });
      req.localbridgeWorkspace = w;
      return parseJsonBody(req, res, next);
    } catch (e) {
      if (!res.headersSent) res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  }, async (req, res) => {
    try {
      const w = req.localbridgeWorkspace;
      const sid = req.headers['mcp-session-id'];
      if (sid) {
        const session = sessions.get(sid);
        if (!session || session.workspaceId !== w.id || session.token !== w.token) return res.status(404).json({ error: 'SESSION_NOT_FOUND' });
        session.lastActive = Date.now();
        session.inFlight++;
        try { return await session.transport.handleRequest(req, res, req.body); }
        finally { session.inFlight--; session.lastActive = Date.now(); }
      }
      if (req.method !== 'POST' || !isInitializeRequest(req.body)) return res.status(400).json({ error: 'INITIALIZE_REQUIRED' });
      if (sessions.size + initializing >= maxSessions) {
        // Recycle the least-recently-active idle session instead of hard-refusing.
        // Some MCP clients (e.g. certain connectors) open many short-lived sessions
        // and never close them; evicting an idle one lets new sessions through.
        let oldestId = null, oldest = Infinity;
        for (const [id, s] of sessions) if (!s.inFlight && s.lastActive < oldest) { oldest = s.lastActive; oldestId = id; }
        if (oldestId && Date.now() - oldest > 5000) {
          try { await closeSession(oldestId); } catch { return res.status(429).json({ error: 'SESSION_LIMIT' }); }
        } else return res.status(429).json({ error: 'SESSION_LIMIT' });
      }
      if (sessions.size + initializing >= maxSessions) return res.status(429).json({ error: 'SESSION_LIMIT' });
      initializing++;
      try {
      const owner = crypto.randomUUID();
      const server = makeServer(w, async () => {
        const latest = await currentWorkspace(w.token);
        return latest?.id === w.id && latest.root === w.root ? latest : null;
      }, audit, jobs, owner, desktop, runtimeInstanceId, getAccessWindow, allowLinux, builds, hardware, verifySharedWorkspace);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => crypto.randomUUID(), enableJsonResponse: true,
        onsessioninitialized: id => sessions.set(id, { server, transport, owner, workspaceId: w.id, token: w.token, lastActive: Date.now(), inFlight: 0 }) });
      transport.onclose = () => { void desktop.release(owner, 'session_closed'); for (const [id, session] of sessions) if (session.transport === transport) sessions.delete(id); };
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
      } finally { initializing--; }
    } catch (e) {
      // Never log req.url: it contains a bearer credential.
      if (!res.headersSent) res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  });
  app.use((err, _req, res, _next) => { if (!res.headersSent) res.status(400).json({ error: 'INVALID_REQUEST' }); });
  const close = async mode => {
    closing = true;
    let handedOff;
    if (mode === 'handoff') handedOff = await commandBackend.handoff();
    clearInterval(pruner); clearInterval(watchdog);
    const closeClients = async () => { await Promise.all([...sessions.keys()].map(closeSession)); await desktop.stop(); };
    if (native) {
      const detached = handedOff || commandBackend.detach();
      await closeClients();
      return detached;
    }
    if (commandBackend) {
      const [result] = await Promise.all([handedOff || commandBackend.stop(mode === 'panic' ? 'panic' : 'stop'), closeClients()]);
      return result;
    }
    await Promise.all([...sessions.keys()].map(closeSession)); jobs.killAll(); builds?.jobs.killAll(); await hardware?.close(); await desktop.stop();
    await Promise.all([jobs.waitIdle(), builds?.jobs.waitIdle()]); await jobs.ready; if (!jobs.hasRunning()) archive?.close();
  };
  return { app, sessions, jobs, desktop, close: () => close('stop'),
    ...(commandBackend && (!native || commandBackend.ownerManaged) ? { handoffForMaintenance: () => close('handoff') } : {}),
    ...(commandBackend && !native ? { panicPrototype: () => close('panic') } : {}) };
}
async function start({ configPath = process.env.LOCALBRIDGE_CONFIG_PATH, auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath(),
  port = Number(process.env.LOCALBRIDGE_PORT ?? 6793), getServiceDeadline, commandBackend = null, publicIngress = false, verifyWorkspace = null, verifySharedWorkspace = null } = {}) {
  if (commandBackend) {
    const workerBackend = require('./worker-mcp.cjs');
    if (workerBackend.isNativeBackend(commandBackend) || workerBackend.isNativeClosedArchiveBackend(commandBackend))
      throw new Error('WORKER_NATIVE_ENTRY_OWNER_REQUIRED');
  }
  // Explicit opt-in only: with no backend, effectiveConfigPath() is the original
  // configPath and every following line behaves exactly as before.
  const effectiveConfig = effectiveConfigPath(configPath, commandBackend);
  const workspaces = await loadConfig(effectiveConfig, { allowSharedWorkspace: !!verifySharedWorkspace });
  // A Worker backend is pinned to one private prototype workspace and cannot be
  // combined with the short-lived public read-only guard.
  if (commandBackend && workspaces.some(w => w.publicReadOnly))
    throw new Error('WORKER_BACKEND_PUBLIC_GUARD_REFUSED');
  // loadConfig isolates entries whose root is unreachable. With none left there
  // is no usable credential: refuse loudly instead of dereferencing an empty
  // list or listening with a service that answers 404 to every MCP request.
  if (!workspaces.some(w => w.enabled)) {
    const missing = await missingWorkspaceRoots(effectiveConfig).catch(() => []);
    const cause = missing.length
      ? missing.length + ' configured root(s) unreachable (UNREACHABLE-ROOT: ' + missing.filter(m => m.enabled).map(m => m.id).join(', ') + ')'
      : 'all configured workspaces are disabled';
    throw new Error('SERVER_NO_ENABLED_WORKSPACE: ' + cause +
      '; run scripts/lb list, restore the path or scripts/lb remove ID, then start again');
  }
  if (workspaces.some(w => w.publicReadOnly)) {
    if (workspaces.length !== 1 || !workspaces[0].publicReadOnly || !workspaces[0].enabled ||
        Date.parse(workspaces[0].expiresAt) <= Date.now()) throw new Error('PUBLIC_CONFIG_INVALID: unexpired separate test config required');
    if (process.env.LOCALBRIDGE_PUBLIC_ACK !== 'I_UNDERSTAND_SHORT_LIVED_READ_ONLY')
      throw new Error('PUBLIC_ACK_REQUIRED: explicit local opt-in needed for public test config');
    await assertPublicReady({ workspaceRoot: workspaces[0].root });
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('INVALID_PORT');
  const audit = new AuditLog(auditPath);
  await audit.checkLocation(workspaces.map(w => w.root));
  await audit.record({ event: 'bridge.starting' });
  const publicWorkspace = workspaces.find(w => w.publicReadOnly) || null;
  const hardwareAdapterFactory = resolveRk3588HardwareAdapter({ publicIngress, publicWorkspace, commandBackend });
  const bridge = createApp({ ...appOptions({ configPath: effectiveConfig, audit, auditPath,
    getServiceDeadline, publicWorkspace, commandBackend }), publicIngress, hardwareAdapterFactory, verifyWorkspace, verifySharedWorkspace });
  let http;
  try {
    http = await new Promise((resolve, reject) => {
      const server = bridge.app.listen(port, '127.0.0.1', () => resolve(server));
      server.once('error', reject);
    });
  } catch (error) {
    // Release timers, sessions and the authorized backend when binding fails.
    try { await bridge.close(); } catch (cleanupError) { error.cause = cleanupError; }
    throw error;
  }
  if (commandBackend) {
    const lifecycle = require('./worker-entry-lifecycle.cjs').workerEntryLifecycle({ backend: commandBackend, bridge, http });
    // Do not expose createApp's raw detach: an entry handoff must also close its
    // listener. This is service quiesce/detach, not owner-child replacement.
    return { ...bridge, http, port: http.address().port, ...lifecycle,
      handoffForMaintenance: lifecycle.maintenanceHandoff, panicPrototype: lifecycle.panic };
  }
  return { ...bridge, http, port: http.address().port, stop: async () => {
    try { await bridge.close(); }
    finally {
      http.closeAllConnections();
      await new Promise(resolve => http.close(resolve));
    }
    await audit.record({ event: 'bridge.stopped' }).catch(() => {});
  } };
}
if (require.main === module) {
  require('./worker-backend-optin.cjs').resolveWorkerBackend().then(commandBackend => start({ commandBackend })).then(instance => {
    console.log('LocalBridge Linux development MCP listening on 127.0.0.1:' + instance.port + ' (loopback only; token not printed)');
    const finish = action => instance[action]().then(() => process.exit(0), () => process.exit(1));
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => finish('stop'));
    if (instance.panic) process.once('SIGUSR1', () => finish('panic'));
    instance.completion?.then(() => process.exit(0), () => process.exit(1));
  }).catch(e => { console.error('Startup refused: ' + e.message); process.exitCode = 1; });
}
module.exports = { createApp, start };
