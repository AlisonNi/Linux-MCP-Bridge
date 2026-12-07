'use strict';
// Workspace command execution: commands is the enable switch. shell=false requires bubblewrap;
// shell=true runs Bash directly as the service Linux user. Remote parameters cannot change this policy.
// Version-1 configurations keep their original enabled/disabled state and sandbox boundary.
// Jobs are scoped to the WORKSPACE, not to an MCP session: the workspace token is the identity, so any session
// holding the same token may poll/cancel the jobs of that workspace. Commands survive session changes and end
// only on completion, timeout, cancel, permission/mode revocation or service stop.
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { StringDecoder } = require('node:string_decoder');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const files = require('./files.cjs');
const { commandPolicy } = require('./command-policy.cjs');

const LIMITS = Object.freeze({
  maxRunning: 4,            // per bridge process
  maxOutputChars: 65536,    // merged tail kept per job (backward compatible)
  maxStreamOutputChars: 32768, // tail kept separately for each stdout/stderr stream
  maxOutputHeadChars: 4096, // beginning of merged output, retained even when the tail rolls over
  maxStoredOutputChars: 135168, // all four buffers combined: 65536 + 2 * 32768 + 4096 UTF-16 characters
  maxWaitMs: 10000,         // bounded request wait; the command timeout remains independent
  maxCommandChars: 16384,
  defaultTimeoutSeconds: 60,
  maxTimeoutSeconds: 600,   // builds on the board can be slow
  killGraceMs: 3000,        // SIGTERM -> SIGKILL
  pipeGraceMs: 2000,        // shell exited but an escaped process still holds the output pipe
  keepFinishedMs: 3600000,
  maxJobs: 200
});
const SHELL = fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh';
const BWRAP_CANDIDATES = ['/usr/bin/bwrap', '/bin/bwrap'];
// Home subdirectories hidden (empty tmpfs) inside the sandbox: LocalBridge tokens, config, audit, SSH and GPG keys.
const HIDDEN_HOME_DIRS = ['.config/localbridge-linux', '.local/state/localbridge-linux', '.ssh', '.gnupg',
  '.aws', '.azure', '.config/gh', '.docker', '.cloudflared'];
const HIDDEN_HOME_FILES = ['.netrc', '.git-credentials'];
function findBwrap() { return BWRAP_CANDIDATES.find(p => fs.existsSync(p)) || null; }
// Whole filesystem read-only; only the workspace root is writable; /tmp is private; sensitive home dirs are hidden.
function sandboxArgs(root, dir, home, privateStateDirectories = []) {
  const args = ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', '--unshare-pid', '--die-with-parent'];
  const existingMaskTarget = rel => {
    // Never let a credential-mask mount follow a symlink to an unrelated target.
    // Check ancestors as well, because e.g. ~/.config itself may be a symlink.
    let target = home;
    for (const part of ['.', ...rel.split('/')]) {
      target = path.join(target, part);
      let st;
      try { st = fs.lstatSync(target); } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
      if (st.isSymbolicLink()) throw new Error('SANDBOX_UNAVAILABLE: credential masking cannot follow symlinks (' + rel + ')');
    }
    return true;
  };
  for (const rel of HIDDEN_HOME_DIRS) {
    const target = path.join(home, rel);
    if (existingMaskTarget(rel)) args.push('--tmpfs', target);
  }
  for (const rel of HIDDEN_HOME_FILES)
    if (existingMaskTarget(rel)) args.push('--ro-bind', '/dev/null', path.join(home, rel));
  // Custom XDG/audit locations must not make private command logs readable in the RO host view.
  const alreadyHidden = ['/tmp', '/dev/shm', ...HIDDEN_HOME_DIRS.map(rel => path.join(home, rel))];
  for (const target of privateStateDirectories)
    if (!alreadyHidden.some(parent => target === parent || target.startsWith(parent + path.sep))) args.push('--tmpfs', target);
  args.push('--bind', root, root, '--chdir', dir);
  return args;
}
// Only these variables reach commands. Agent sockets, desktop/session buses and LocalBridge settings are never passed.
const ENV_KEEP = ['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'TMPDIR'];

function childEnv() {
  const env = {};
  for (const k of ENV_KEEP) if (typeof process.env[k] === 'string') env[k] = process.env[k];
  const nodeBin = path.dirname(process.execPath);
  const parts = (env.PATH || '/usr/local/bin:/usr/bin:/bin').split(':').filter(Boolean);
  if (!parts.includes(nodeBin)) parts.unshift(nodeBin);
  env.PATH = parts.join(':');
  if (!env.LANG) env.LANG = 'C.UTF-8';
  env.SHELL = SHELL;
  env.TERM = 'dumb';
  env.GIT_TERMINAL_PROMPT = '0';
  env.DEBIAN_FRONTEND = 'noninteractive';
  env.LOCALBRIDGE_JOB = '1';
  return env;
}

function validateWaitMs(waitMs) {
  if (!Number.isInteger(waitMs) || waitMs < 0 || waitMs > LIMITS.maxWaitMs)
    throw new Error('INVALID_WAIT: 0-' + LIMITS.maxWaitMs + ' milliseconds');
}

function nextPollAfterMs(elapsedMs) {
  // A quick first follow-up avoids an unnecessary second of latency for short commands.
  return Math.min(1000, 200 * 2 ** Math.min(3, Math.floor(elapsedMs / 1000)));
}

class Jobs {
  constructor(onEvent = () => {}, { archive = null, runtimeInstanceId = null, snapshotValidator = () => true, privateStateDirectories = [], beforeSpawn = () => {} } = {}) {
    this.jobs = new Map(); this.onEvent = onEvent; this.starting = 0;
    this.archive = archive; this.runtimeInstanceId = runtimeInstanceId; this.snapshotValidator = snapshotValidator;
    this.privateStateDirectories = privateStateDirectories;
    this.beforeSpawn = beforeSpawn;
    this.ready = Promise.resolve();
  }
  async prepare(workspace, archiveOptions) {
    await this.ready;
    if (!this.archive?.available) return;
    const records = this.archive.matching(workspace, archiveOptions), retainedIds = new Set(records.map(r => r.jobId));
    for (const [id, job] of this.jobs) if (job.historyRecovered && job.workspaceId === workspace.id && !retainedIds.has(id)) this.jobs.delete(id);
    // Recover only confirmed results, never processes or commands. Root identity is part of ownership.
    for (const record of records) {
      if (this.jobs.has(record.jobId)) continue;
      const s = record.snapshot;
      if (!s || !this.snapshotValidator(s) || s.jobId !== record.jobId || s.completed !== true ||
          !['exited', 'killed'].includes(s.status) || !Number.isFinite(Date.parse(s.startedAt)) || !Number.isFinite(Date.parse(s.endedAt))) {
        record.snapshot = null; continue;
      }
      this.jobs.set(record.jobId, { id: record.jobId, workspaceId: workspace.id, workspaceRoot: workspace.root,
        output: s.output, outputHead: s.outputHead, stdoutTail: s.stdoutTail, stderrTail: s.stderrTail,
        outputChars: s.totalOutputChars, stdoutChars: s.totalStdoutChars, stderrChars: s.totalStderrChars,
        cwd: s.cwd, executionMode: s.executionMode, timeoutSeconds: s.timeoutSeconds, sandboxed: s.sandboxed,
        done: true, exitCode: s.exitCode, signal: s.signal, reason: s.reason,
        startedAt: Date.parse(s.startedAt), endedAt: Date.parse(s.endedAt), waiters: new Set(),
        archiveState: s.archiveState, historyRecovered: true, sourceRuntimeInstanceId: record.runtimeInstanceId });
    }
  }
  incomplete(workspace, archiveOptions) {
    return this.archive?.matching(workspace, archiveOptions).filter(r => !r.snapshot && !this.jobs.has(r.jobId)).map(r => r.jobId) || [];
  }
  async getOutput(workspace, id, options = {}, archiveOptions) {
    await this.prepare(workspace, archiveOptions);
    const readLog = () => {
      if (options.logOffset === undefined) return undefined;
      if (!this.archive?.available) throw new Error('JOB_ARCHIVE_UNAVAILABLE: log paging is unavailable');
      return this.archive.read(workspace, id, options.logOffset, options.logBytes ?? 65536, archiveOptions);
    };
    if (this.incomplete(workspace, archiveOptions).includes(id)) {
      const archivedLog = readLog();
      const error = new Error('JOB_INTERRUPTED: no confirmed final result; command will not be replayed');
      error.details = { jobId: id, ...(archivedLog ? { archivedLog } : {}) }; throw error;
    }
    const result = await this.waitOutput(workspace.id, id, { ...options, workspaceRoot: workspace.root });
    const archivedLog = readLog();
    return { ...result, ...(archivedLog ? { archivedLog } : {}) };
  }
  running() { return [...this.jobs.values()].filter(j => !j.done); }
  hasRunning() { return this.starting > 0 || this.running().length > 0; }

  async run(workspace, command, { cwd = '.', timeoutSeconds = LIMITS.defaultTimeoutSeconds, allowUnsandboxed = false, waitMs = 0 } = {}, submission) {
    const policy = commandPolicy(workspace);
    if (!workspace || !workspace.enabled || !policy.enabled) throw new Error('PERMISSION_DENIED: commands disabled for this workspace');
    if (typeof command !== 'string' || !command.trim() || command.length > LIMITS.maxCommandChars || command.includes('\0'))
      throw new Error('INVALID_COMMAND: 1-' + LIMITS.maxCommandChars + ' characters, no NUL');
    const result = await this.launch(workspace, { cwd, timeoutSeconds, waitMs }, dir => {
      const bwrap = policy.host ? null : findBwrap();
      if (!policy.host && !bwrap) throw new Error('SANDBOX_UNAVAILABLE: sandbox mode requires bubblewrap; allowUnsandboxed cannot override local policy. The owner can explicitly select host mode locally.');
      const privateDirectories = [...this.privateStateDirectories, ...(this.archive ? [this.archive.directory] : [])];
      const argv = bwrap ? [bwrap, ...sandboxArgs(workspace.root, dir, os.homedir(), privateDirectories), '--', SHELL, '-c', command] : [SHELL, '-c', command];
      return { argv, env: childEnv(), executionMode: policy.mode, sandboxed: !!bwrap };
    }, submission);
    return { ...result, ...(allowUnsandboxed === true ? { ignoredFields: ['allowUnsandboxed'] } : {}) };
  }

  // Internal launcher for trusted prepared argv and ordinary Bash jobs.
  async launch(workspace, { cwd = '.', timeoutSeconds, waitMs = 0, kind }, prepare, submission) {
    await this.ready;
    if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > LIMITS.maxTimeoutSeconds)
      throw new Error('INVALID_TIMEOUT: 1-' + LIMITS.maxTimeoutSeconds + ' seconds');
    validateWaitMs(waitMs);
    if (this.starting + this.running().length >= LIMITS.maxRunning) throw new Error('BUSY: ' + LIMITS.maxRunning + ' running commands maximum');
    this.starting++;
    let job;
    try {
      const dir = await files.resolve(workspace.root, cwd, { allowRoot: true });
      if (!(await fsp.stat(dir)).isDirectory()) throw new Error('INVALID_CWD: directory required');
      this.prune();
      const id = submission?.jobId ?? (kind === 'build' ? 'build-' : '') + randomUUID();
      const { argv, env, executionMode, sandboxed, metadata, finalize, fds = [] } = await prepare(dir, id);
      try { this.beforeSpawn(workspace); } catch (error) { finalize?.(false); throw error; }
      let archiveSession;
      if (this.archive) {
        try { archiveSession = this.archive.open(workspace, id, this.runtimeInstanceId); }
        catch (e) { throw new Error(String(e.message).startsWith('JOB_ARCHIVE_FULL') ? e.message : 'JOB_ARCHIVE_UNAVAILABLE: command was not started'); }
      }
      let child;
      try {
        if (submission) {
          await submission.authorize();
          this.beforeSpawn(workspace);
        }
        child = spawn(argv[0], argv.slice(1), { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe', ...fds], detached: true });
      }
      catch (e) { archiveSession?.finish(null); finalize?.(false); throw e; }
      job = { id, workspaceId: workspace.id, child, pid: child.pid, output: '', outputHead: '', stdoutTail: '', stderrTail: '',
        truncated: false, outputChars: 0, stdoutChars: 0, stderrChars: 0, waiters: new Set(),
        cwd: path.relative(workspace.root, dir) || '.', workspaceRoot: workspace.root, executionMode,
        timeoutSeconds, sandboxed, metadata, archiveState: archiveSession ? 'writing' : 'disabled', historyRecovered: false,
        sourceRuntimeInstanceId: this.runtimeInstanceId,
        done: false, exitCode: null, signal: null, reason: null, startedAt: Date.now(), endedAt: null, timer: null, killTimer: null, exitTimer: null };
      this.jobs.set(id, job);
      const append = (s, stream) => {
        if (!s || job.done) return;
        if (archiveSession) { archiveSession.append(s); job.archiveState = archiveSession.state; }
        job.outputChars += s.length;
        if (job.outputHead.length < LIMITS.maxOutputHeadChars)
          job.outputHead += s.slice(0, LIMITS.maxOutputHeadChars - job.outputHead.length);
        job.output += s;
        if (job.output.length > LIMITS.maxOutputChars) { job.output = job.output.slice(-LIMITS.maxOutputChars); job.truncated = true; }
        const tailKey = stream + 'Tail', charsKey = stream + 'Chars';
        job[charsKey] += s.length;
        job[tailKey] = (job[tailKey] + s).slice(-LIMITS.maxStreamOutputChars);
      };
      for (const [stream, name] of [[child.stdout, 'stdout'], [child.stderr, 'stderr']]) {
        const decoder = new StringDecoder('utf8');
        stream.on('data', b => append(decoder.write(b), name));
        stream.on('end', () => append(decoder.end(), name));
      }
      const finish = (code, signal) => {
        if (job.done) return;
        job.done = true; job.exitCode = code; job.signal = signal; job.endedAt = Date.now();
        clearTimeout(job.timer); clearTimeout(job.killTimer); clearTimeout(job.exitTimer);
        // Leftover members of the process group (e.g. background children holding no pipes) are cleaned up too.
        try { process.kill(-job.pid, 'SIGKILL'); } catch {}
        if (finalize) job.metadata = { ...job.metadata, ...finalize(code === 0 && !job.reason && !signal) };
        if (archiveSession) job.archiveState = archiveSession.finish(this.status(job));
        for (const notify of job.waiters) notify();
        this.onEvent('command.finished', job);
      };
      child.on('error', e => { append('\n[spawn error] ' + e.message + '\n', 'stderr'); finish(null, null); });
      child.on('close', (code, signal) => finish(code, signal));
      // If an escaped background process (e.g. via setsid) keeps stdout/stderr open, 'close' never fires.
      // Finish shortly after the shell itself exits so the job does not stay "running" and hold a slot.
      child.on('exit', (code, signal) => {
        job.exitTimer = setTimeout(() => {
          if (job.done) return;
          append('\n[output closed: a background process kept the output pipe open]\n', 'stderr');
          child.stdout.destroy(); child.stderr.destroy();
          finish(code, signal);
        }, LIMITS.pipeGraceMs);
        job.exitTimer.unref?.();
      });
      job.timer = setTimeout(() => this.kill(job, 'timeout'), timeoutSeconds * 1000);
      job.timer.unref?.();
      this.onEvent('command.started', job);
    } finally { this.starting--; }
    // Release the startup reservation before waiting: this job already occupies a running slot.
    const result = await this.waitOutput(workspace.id, job.id, { waitMs });
    return { ...result, nextAction: result.completed ? 'inspect_result' : 'get_command_output' };
  }

  kill(job, reason) {
    if (!job || job.done) return false;
    // Repeated cancellation must not postpone the original SIGKILL deadline.
    if (job.reason) return false;
    if (!job.reason) job.reason = reason;
    try { process.kill(-job.pid, 'SIGTERM'); } catch {}
    clearTimeout(job.killTimer);
    job.killTimer = setTimeout(() => { if (!job.done) { try { process.kill(-job.pid, 'SIGKILL'); } catch {} } }, LIMITS.killGraceMs);
    job.killTimer.unref?.();
    return true;
  }

  owned(id, workspaceId, workspaceRoot) {
    const job = typeof id === 'string' ? this.jobs.get(id) : null;
    // Jobs of other workspaces are indistinguishable from unknown ids.
    if (!job || job.workspaceId !== workspaceId || (workspaceRoot && job.workspaceRoot !== workspaceRoot)) throw new Error('JOB_NOT_FOUND');
    return job;
  }

  status(job, tailChars = LIMITS.maxOutputChars, headChars = LIMITS.maxOutputHeadChars) {
    const length = Math.max(0, Math.min(tailChars, LIMITS.maxOutputChars));
    const output = length === 0 ? '' : job.output.slice(-length);
    const streamLength = Math.min(length, LIMITS.maxStreamOutputChars);
    const stdoutTail = streamLength === 0 ? '' : job.stdoutTail.slice(-streamLength);
    const stderrTail = streamLength === 0 ? '' : job.stderrTail.slice(-streamLength);
    const outputHead = job.outputHead.slice(0, Math.max(0, Math.min(headChars, LIMITS.maxOutputHeadChars)));
    const elapsedMs = (job.endedAt || Date.now()) - job.startedAt;
    return { jobId: job.id, status: job.done ? (job.reason ? 'killed' : 'exited') : (job.reason ? 'stopping' : 'running'),
      exitCode: job.exitCode, signal: job.signal, reason: job.reason, elapsedMs,
      output, outputTruncated: output.length < job.outputChars, totalOutputChars: job.outputChars,
      outputHead, outputHeadTruncated: outputHead.length < job.outputChars,
      stdoutTail, stdoutTailTruncated: stdoutTail.length < job.stdoutChars, totalStdoutChars: job.stdoutChars,
      stderrTail, stderrTailTruncated: stderrTail.length < job.stderrChars, totalStderrChars: job.stderrChars,
      outputIncluded: length > 0 || headChars > 0, truncationScope: 'response',
      outputBufferTruncated: job.output.length < job.outputChars, outputHeadBufferTruncated: job.outputHead.length < job.outputChars,
      stdoutBufferTruncated: job.stdoutTail.length < job.stdoutChars, stderrBufferTruncated: job.stderrTail.length < job.stderrChars,
      cwd: job.cwd, timeoutSeconds: job.timeoutSeconds, sandboxed: job.sandboxed, executionMode: job.executionMode,
      startedAt: new Date(job.startedAt).toISOString(), endedAt: job.endedAt ? new Date(job.endedAt).toISOString() : null,
      completed: job.done, success: job.done && job.exitCode === 0 && !job.reason && !job.signal && !job.metadata?.buildError,
      ...job.metadata,
      nextPollAfterMs: job.done ? 0 : nextPollAfterMs(elapsedMs), archiveState: job.archiveState || 'disabled',
      historyRecovered: job.historyRecovered === true, sourceRuntimeInstanceId: job.sourceRuntimeInstanceId || null };
  }

  output(workspaceId, id, { tailChars, headChars = tailChars === 0 ? 0 : LIMITS.maxOutputHeadChars } = {}) {
    return this.status(this.owned(id, workspaceId), tailChars, headChars);
  }
  async waitOutput(workspaceId, id, { tailChars, headChars, waitMs = 0, workspaceRoot } = {}) {
    const job = this.owned(id, workspaceId, workspaceRoot);
    validateWaitMs(waitMs);
    if (!job.done && waitMs > 0) await new Promise(resolve => {
      // Every caller owns one bounded timer and one callback; either completion or timeout removes both.
      let timer;
      const settled = () => { clearTimeout(timer); job.waiters.delete(settled); resolve(); };
      timer = setTimeout(settled, waitMs);
      job.waiters.add(settled);
    });
    return this.status(job, tailChars, headChars ?? (tailChars === 0 ? 0 : LIMITS.maxOutputHeadChars));
  }
  cancel(workspaceId, id, workspaceRoot) {
    const job = this.owned(id, workspaceId, workspaceRoot);
    const requested = this.kill(job, 'cancelled');
    return { jobId: job.id, cancelRequested: requested, status: this.status(job, 0).status };
  }
  list(workspaceId, workspaceRoot) {
    return [...this.jobs.values()].filter(j => j.workspaceId === workspaceId && (!workspaceRoot || j.workspaceRoot === workspaceRoot))
      .sort((a, b) => (a.done - b.done) || (b.startedAt - a.startedAt))
      .map(j => {
        const s = this.status(j, 0, 0);
        s.truncationScope = 'retained-buffer';
        s.outputTruncated = s.outputBufferTruncated;
        s.outputHeadTruncated = s.outputHeadBufferTruncated;
        s.stdoutTailTruncated = s.stdoutBufferTruncated;
        s.stderrTailTruncated = s.stderrBufferTruncated;
        for (const key of ['output', 'outputHead', 'stdoutTail', 'stderrTail']) delete s[key];
        return s;
      });
  }
  killWhere(predicate, reason) { let n = 0; for (const j of this.jobs.values()) if (!j.done && predicate(j) && this.kill(j, reason)) n++; return n; }
  killAll(reason = 'bridge_stopped') { return this.killWhere(() => true, reason); }
  async waitIdle(ms = LIMITS.killGraceMs + 2000) {
    const end = Date.now() + ms;
    while (this.running().length && Date.now() < end) await new Promise(r => setTimeout(r, 50));
    return this.running().length === 0;
  }
  prune() {
    const now = Date.now();
    for (const [key, j] of this.jobs) if (j.done && now - j.endedAt > LIMITS.keepFinishedMs) this.jobs.delete(key);
    for (const [key, j] of this.jobs) { if (this.jobs.size <= LIMITS.maxJobs) break; if (j.done) this.jobs.delete(key); }
  }
}
module.exports = { Jobs, LIMITS, childEnv, SHELL, findBwrap, sandboxArgs, BWRAP_CANDIDATES };
