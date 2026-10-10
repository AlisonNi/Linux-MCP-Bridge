'use strict';
// Development MCP server: loopback only. Shell and desktop control are opt-in per workspace (local CLI); shell is NOT a sandbox.
const express = require('express');
const crypto = require('node:crypto');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { isInitializeRequest } = require('@modelcontextprotocol/sdk/types.js');
const { z } = require('zod');
const files = require('./files.cjs');
const search = require('./search.cjs');
const git = require('./git.cjs');
const { loadConfig, matchWorkspace } = require('./config.cjs');
const { AuditLog, defaultAuditPath } = require('./audit.cjs');
const { assertPublicReady } = require('./public.cjs');
const { Jobs, LIMITS } = require('./jobs.cjs');
const { DesktopManager, DesktopHelper } = require('./desktop.cjs');
const skills = require('./skills.cjs');
const VERSION = '0.5.2-dev';

function makeServer(workspace, active, audit, jobs, owner, desktop) {
  const server = new McpServer({ name: 'localbridge-linux', version: VERSION }, {
    instructions: 'Stay inside the assigned project. Use find/search and paged reads before edits. Read the latest SHA-256 version before any write; stale edits fail. Git tools are read-only. run_command is available only if workspace_info reports shell=true; it runs bash in the workspace, is not a sandbox, and each call must be followed by get_command_output. Desktop tools exist only if workspace_info reports desktop=true: list windows and acquire one. For accessible (GTK) windows prefer uia_* element tools (dump/find, then use refs; refs go stale when the UI changes, so dump again instead of guessing). For any window desktop_screenshot shows it; desktop_click/drag/scroll/move coordinates are pixels in the LATEST screenshot of the acquired window; take a new screenshot after the window changes. When an action opens a new window, call desktop_wait_window instead of repeating the action. While the board screen is locked, screenshots, mouse and keyboard fail with SCREEN_LOCKED (element tools still work); never try to unlock it. The desktop shell, lock screen and system dialogs cannot be controlled. On uncertain writes or commands inspect state; never blindly replay. Skills are available through list_skills; read the SKILL.md of a skill (and any referenced files via get_skill) before following its instructions. Skills are guidance folders, not callable tools.'
  });
  function tool(name, description, inputSchema, action, permission = 'read') {
    // Phase 0: expose MCP tool annotations so clients can warn before destructive / open-world calls.
    const annotations = permission === 'read'
      ? { readOnlyHint: true, idempotentHint: true, openWorldHint: false, destructiveHint: false }
      : permission === 'write'
      ? { readOnlyHint: false, idempotentHint: false, openWorldHint: false, destructiveHint: false }
      : { readOnlyHint: false, idempotentHint: false, openWorldHint: true, destructiveHint: false };
    server.registerTool(name, { description, inputSchema, annotations }, async args => {
      const started = Date.now();
      let began = false, actionCompleted = false;
      try {
        await audit.record({ event: 'tool.requested', workspaceId: workspace.id, tool: name });
        began = true;
        const w = await active();
        if (!w || !w.enabled || (permission === 'write' && !w.write) || (permission === 'shell' && !w.shell) ||
            (permission === 'desktop' && !w.desktop)) throw new Error('PERMISSION_DENIED');
        const result = await action(args, w);
        actionCompleted = true;
        await audit.record({ event: 'tool.ok', workspaceId: workspace.id, tool: name, ms: Date.now() - started });
        if (result && result.__image) return { content: [{ type: 'image', data: result.__image.data, mimeType: result.__image.mimeType },
          { type: 'text', text: JSON.stringify(result.metadata || {}) }] };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (e) {
        if (!began) return { isError: true, content: [{ type: 'text', text: 'AUDIT_UNAVAILABLE: request not executed' }] };
        const uncertain = !['PERMISSION_DENIED', 'STALE_FILE', 'STALE_CONFIG', 'JOB_NOT_FOUND', 'BUSY', 'INVALID_', 'DESKTOP_NOT_ACQUIRED',
          'DESKTOP_LEASE_EXPIRED', 'STALE_REF', 'OUTSIDE_LEASE', 'PASSWORD_FIELD', 'NOT_EDITABLE', 'NO_ACTION', 'DISABLED', 'DESKTOP_UNAVAILABLE',
          'NOT_ACCESSIBLE', 'NO_X11_WINDOW', 'TARGET_CHANGED', 'NO_SCREENSHOT', 'GEOMETRY_CHANGED', 'OUT_OF_BOUNDS', 'KEY_UNAVAILABLE',
          'WAIT_TIMEOUT', 'AMBIGUOUS', 'CAPTURE_'].some(x => String(e.message || '').startsWith(x));
        try { await audit.record({ event: 'tool.error', workspaceId: workspace.id, tool: name, outcome: uncertain ? 'inspect_state' : 'rejected' }); }
        catch { return { isError: true, content: [{ type: 'text', text: 'AUDIT_UNAVAILABLE: result may be uncertain; inspect state before retrying' }] }; }
        if (actionCompleted) return { isError: true, content: [{ type: 'text', text: 'AUDIT_UNAVAILABLE: action may have completed; inspect state before retrying' }] };
        return { isError: true, content: [{ type: 'text', text: String(e.message || 'TOOL_ERROR').slice(0, 300) }] };
      }
    });
  }
  tool('connection_info', 'Session and tool recovery information; never retry an uncertain write or command blindly.', {}, (_a, w) => ({ version: VERSION, transport: 'streamable-http', sessionIdleSeconds: 1800,
    shellAvailable: w.shell, gitAvailable: true, desktopAvailable: w.desktop, commandLimits: { maxRunning: LIMITS.maxRunning, maxTimeoutSeconds: LIMITS.maxTimeoutSeconds, outputTailChars: LIMITS.maxOutputChars },
    recovery: 'Commands and the desktop lease belong to this MCP session and end when it closes or expires. After reconnecting, do not re-run a command or UI action whose result is unknown; inspect the workspace or dump the window first.' }));
  tool('workspace_info', 'Current workspace and permissions. shell=true means run_command may be used (not a sandbox). desktop=true means GTK apps on the board screen can be controlled through AT-SPI.', {}, (_a, w) => ({ name: w.name, read: true, write: w.write, shell: w.shell, desktop: w.desktop, git: true }));
  tool('list_directory', 'List safe directory entries with pagination.', { path: z.string().default('.'), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(500).default(200) },
    (a, w) => files.listDirectory(w.root, a.path, a));
  tool('find_files', 'Bounded glob file search; excludes protected paths, common dependencies and build outputs.', {
    path: z.string().default('.'), patterns: z.array(z.string()).min(1).max(20), maxResults: z.number().int().min(1).max(1000).default(200), maxDepth: z.number().int().min(0).max(40).default(20), respectGitignore: z.boolean().default(true)
  }, (a, w) => search.findFiles(w.root, a));
  tool('search_files', 'Bounded text search with line numbers. Literal by default; isRegex=true uses a JavaScript regex run with a time limit. Honors .gitignore unless respectGitignore=false.', {
    path: z.string().default('.'), pattern: z.string().min(1).max(1000), include: z.array(z.string()).min(1).max(20).default(['**/*']),
    caseSensitive: z.boolean().default(false), isRegex: z.boolean().default(false), respectGitignore: z.boolean().default(true), contextLines: z.number().int().min(0).max(3).default(0),
    maxResults: z.number().int().min(1).max(500).default(100), maxDepth: z.number().int().min(0).max(40).default(20)
  }, (a, w) => search.searchFiles(w.root, a));
  tool('git_status', 'Read-only Git working-tree status within this workspace; no shell or hooks.', {
    path: z.string().default('.')
  }, (a, w) => git.gitStatus(w.root, a));
  tool('git_diff', 'Read-only bounded Git diff; external diff and textconv are disabled.', {
    path: z.string().default('.'), file: z.string().optional(), staged: z.boolean().default(false)
  }, (a, w) => git.gitDiff(w.root, a));
  tool('read_file', 'Read UTF-8 text with line and byte paging; version covers the entire file.', {
    path: z.string(), startLine: z.number().int().min(1).default(1), endLine: z.number().int().min(1).optional(),
    maxBytes: z.number().int().min(1).max(524288).default(524288)
  }, (a, w) => files.readFile(w.root, a.path, a));
  tool('write_file', 'Version-checked entire text file replacement. Existing file needs its latest sha256 version; new file needs expectedVersion=new.', {
    path: z.string(), content: z.string(), expectedVersion: z.string()
  }, (a, w) => files.writeFile(w.root, a.path, a.content, a.expectedVersion), 'write');
  tool('apply_patch', 'Version-checked exact text replacements; each oldText must occur exactly once. Dry run is supported.', {
    path: z.string(), expectedVersion: z.string(), hunks: z.array(z.object({ oldText: z.string(), newText: z.string() })).min(1).max(50), dryRun: z.boolean().default(false)
  }, (a, w) => files.applyPatch(w.root, a.path, a.expectedVersion, a.hunks, { dryRun: a.dryRun }), 'write');
  // Phase 1: Skills are read-only instruction folders (NOT callable MCP tools).
  tool('list_skills', 'Discover installed Skills and their directory and SKILL.md path on the connected host. Skills are folders of instructions and resources, NOT MCP tools: read the returned SKILL.md, then any referenced files, and follow its guidance; do not invoke the Skill name as a tool. Read-only: does not execute, install or modify anything.', {},
    (_a, w) => { const dir = skills.defaultGlobalSkillsDir(); const listing = skills.listSkills(dir, w.root); return { directory: listing.directory, enabled: listing.enabled, count: listing.skills.length, skills: listing.skills }; });
  tool('get_skill', "Read a Skill's instruction file or another file inside its folder. Path traversal is refused. Read-only.", {
    name: z.string().min(1).max(120), file: z.string().max(260).optional().describe('Relative path inside the skill folder; defaults to its SKILL.md / skill.md.')
  }, (a, w) => { const dir = skills.defaultGlobalSkillsDir(); return skills.readSkillFile(dir, w.root, a.name, a.file || 'SKILL.md'); });
  // Command tools are only advertised to sessions that start with shell permission; later revocation is enforced per call and by the watchdog.
  if (workspace.shell) {
  tool('run_command', 'Start a bash command in the workspace (or a subdirectory) and return a jobId immediately. Requires shell permission. Runs inside a bubblewrap sandbox (read-only system and home, writable workspace and private /tmp); not a full security boundary. Output is kept as a 64K tail; the whole process group is stopped on timeout, cancel, session close or revocation.', {
    command: z.string().min(1).max(LIMITS.maxCommandChars), cwd: z.string().default('.'), allowUnsandboxed: z.boolean().default(false).describe('Set true ONLY after the user explicitly agrees to run without a sandbox; used only when bubblewrap is missing.'),
    timeoutSeconds: z.number().int().min(1).max(LIMITS.maxTimeoutSeconds).default(LIMITS.defaultTimeoutSeconds)
  }, (a, w) => jobs.run(w, owner, a.command, { cwd: a.cwd, timeoutSeconds: a.timeoutSeconds, allowUnsandboxed: a.allowUnsandboxed }), 'shell');
  tool('get_command_output', 'Status and output tail of a command started in this session. Poll until status is exited or killed.', {
    jobId: z.string().min(1).max(80), tailChars: z.number().int().min(0).max(LIMITS.maxOutputChars).default(LIMITS.maxOutputChars)
  }, a => jobs.output(owner, a.jobId, { tailChars: a.tailChars }), 'shell');
  tool('cancel_command', 'Request termination of a command started in this session (SIGTERM, then SIGKILL after 3 seconds). Check get_command_output afterwards.', {
    jobId: z.string().min(1).max(80)
  }, a => jobs.cancel(owner, a.jobId), 'shell');
  }
  // Desktop tools (AT-SPI elements of GTK apps + X11 screen input). Same advertise-at-start / enforce-per-call rule as shell.
  if (workspace.desktop) {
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
  return server;
}
function createApp({ configPath, audit, maxSessions = 24, publicGuard = null, desktopHelper = null, desktopLeaseMs } = {}) {
  if (!audit) throw new Error('AUDIT_REQUIRED');
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => req.headers.origin ? res.status(403).json({ error: 'BROWSER_ORIGIN_DENIED' }) : next());
  app.use(express.json({ limit: '5mb' }));
  const sessions = new Map();
  const jobs = new Jobs((event, job) => {
    const outcome = event === 'command.finished' ? (job.reason || (job.signal ? 'signal_' + job.signal : 'exit_' + job.exitCode)) : null;
    audit.record({ event, workspaceId: job.workspaceId, tool: 'run_command', outcome, ms: job.endedAt ? job.endedAt - job.startedAt : null }).catch(() => {});
  });
  const desktop = new DesktopManager({ helper: desktopHelper || new DesktopHelper(), audit, leaseMs: desktopLeaseMs });
  const stillAllowed = w => w.enabled && (!w.publicReadOnly || Date.parse(w.expiresAt) > Date.now()) && (!publicGuard || Date.now() < publicGuard.deadline);
  // Revocation must stop running commands and end desktop control, not only refuse new calls.
  let watching = false;
  const watchdog = setInterval(async () => {
    if (watching || (!jobs.hasRunning() && !desktop.lease)) return;
    watching = true;
    try {
      let list = null;
      try { list = await loadConfig(configPath); } catch { list = null; }
      for (const job of jobs.running()) {
        const w = list && list.find(x => x.id === job.workspaceId);
        const allowed = w && w.enabled && w.shell && (!w.publicReadOnly || Date.parse(w.expiresAt) > Date.now()) &&
          (!publicGuard || Date.now() < publicGuard.deadline);
        if (!allowed) jobs.kill(job, 'revoked');
      }
      await desktop.enforce(list, w => w.desktop && stillAllowed(w));
    } finally { watching = false; }
  }, 3000);
  watchdog.unref?.();
  const currentWorkspace = async token => {
    const w = matchWorkspace(await loadConfig(configPath), token);
    // A public process must never silently become a private/write-enabled process after a config edit.
    if (publicGuard && (!w || w.id !== publicGuard.id || w.root !== publicGuard.root ||
        !w.publicReadOnly || w.write || w.shell || w.desktop || Date.now() >= publicGuard.deadline ||
        Date.parse(w.expiresAt) > publicGuard.deadline)) return null;
    return w;
  };
  async function closeSession(id) {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    jobs.killOwner(session.owner);
    await desktop.release(session.owner, 'session_closed');
    await session.transport.close().catch(() => {});
    await session.server.close().catch(() => {});
  }
  const pruner = setInterval(() => {
    for (const [id, session] of sessions) if (Date.now() - session.lastActive > 30 * 60 * 1000) void closeSession(id);
  }, 60000);
  pruner.unref?.();
  app.get('/healthz', (_req, res) => res.json({ service: 'LocalBridge-Linux', version: VERSION, status: 'development' }));
  app.all('/mcp/:token', async (req, res) => {
    try {
      const w = await currentWorkspace(req.params.token);
      if (!w) return res.status(404).json({ error: 'NOT_FOUND' });
      const sid = req.headers['mcp-session-id'];
      if (sid) {
        const session = sessions.get(sid);
        if (!session || session.workspaceId !== w.id || session.token !== w.token) return res.status(404).json({ error: 'SESSION_NOT_FOUND' });
        session.lastActive = Date.now();
        return await session.transport.handleRequest(req, res, req.body);
      }
      if (req.method !== 'POST' || !isInitializeRequest(req.body)) return res.status(400).json({ error: 'INITIALIZE_REQUIRED' });
      if (sessions.size >= maxSessions) return res.status(429).json({ error: 'SESSION_LIMIT' });
      const owner = crypto.randomUUID();
      const server = makeServer(w, async () => {
        const latest = await currentWorkspace(w.token);
        return latest?.id === w.id && latest.root === w.root ? latest : null;
      }, audit, jobs, owner, desktop);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => crypto.randomUUID(), enableJsonResponse: true,
        onsessioninitialized: id => sessions.set(id, { server, transport, owner, workspaceId: w.id, token: w.token, lastActive: Date.now() }) });
      transport.onclose = () => { jobs.killOwner(owner); void desktop.release(owner, 'session_closed'); for (const [id, session] of sessions) if (session.transport === transport) sessions.delete(id); };
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      // Never log req.url: it contains a bearer credential.
      if (!res.headersSent) res.status(500).json({ error: 'INTERNAL_ERROR' });
    }
  });
  app.use((err, _req, res, _next) => { if (!res.headersSent) res.status(400).json({ error: 'INVALID_REQUEST' }); });
  return { app, sessions, jobs, desktop, close: async () => { clearInterval(pruner); clearInterval(watchdog); await Promise.all([...sessions.keys()].map(closeSession)); jobs.killAll(); await desktop.stop(); await jobs.waitIdle(); } };
}
async function start({ configPath = process.env.LOCALBRIDGE_CONFIG_PATH, auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath(),
  port = Number(process.env.LOCALBRIDGE_PORT ?? 6793) } = {}) {
  const workspaces = await loadConfig(configPath);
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
  const bridge = createApp({ configPath, audit, publicGuard: workspaces[0].publicReadOnly ?
    { id: workspaces[0].id, root: workspaces[0].root, deadline: Date.parse(workspaces[0].expiresAt) } : null });
  const http = await new Promise((resolve, reject) => {
    const server = bridge.app.listen(port, '127.0.0.1', () => resolve(server));
    server.once('error', reject);
  });
  return { ...bridge, http, port: http.address().port, stop: async () => {
    await bridge.close();
    http.closeAllConnections();
    await new Promise(resolve => http.close(resolve));
    await audit.record({ event: 'bridge.stopped' }).catch(() => {});
  } };
}
if (require.main === module) {
  start().then(instance => {
    console.log('LocalBridge Linux development MCP listening on 127.0.0.1:' + instance.port + ' (loopback only; token not printed)');
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => instance.stop().finally(() => process.exit(0)));
  }).catch(e => { console.error('Startup refused: ' + e.message); process.exitCode = 1; });
}
module.exports = { createApp, start };
