'use strict';
// Controlled command execution for a workspace. Commands run inside a bubblewrap sandbox: the system and home
// directories are read-only, only the workspace root and a private /tmp are writable. Not a complete security boundary
// (shared kernel and network). Disabled unless the local owner enables `shell` for the workspace.
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { StringDecoder } = require('node:string_decoder');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const files = require('./files.cjs');

const LIMITS = Object.freeze({
  maxRunning: 4,            // per bridge process
  maxOutputChars: 65536,    // tail kept per job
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
const HIDDEN_HOME_DIRS = ['.config/localbridge-linux', '.local/state/localbridge-linux', '.ssh', '.gnupg'];
function findBwrap() { return BWRAP_CANDIDATES.find(p => fs.existsSync(p)) || null; }
// Whole filesystem read-only; only the workspace root is writable; /tmp is private; sensitive home dirs are hidden.
function sandboxArgs(root, dir, home) {
  const args = ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', '--unshare-pid', '--die-with-parent'];
  for (const rel of HIDDEN_HOME_DIRS) {
    const target = path.join(home, rel);
    if (fs.existsSync(target)) args.push('--tmpfs', target);
  }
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

class Jobs {
  constructor(onEvent = () => {}) { this.jobs = new Map(); this.onEvent = onEvent; this.starting = 0; }
  running() { return [...this.jobs.values()].filter(j => !j.done); }
  hasRunning() { return this.starting > 0 || this.running().length > 0; }

  async run(workspace, owner, command, { cwd = '.', timeoutSeconds = LIMITS.defaultTimeoutSeconds, allowUnsandboxed = false } = {}) {
    if (!workspace || !workspace.enabled || !workspace.shell) throw new Error('PERMISSION_DENIED: shell disabled for this workspace');
    if (typeof owner !== 'string' || !owner) throw new Error('OWNER_REQUIRED');
    if (typeof command !== 'string' || !command.trim() || command.length > LIMITS.maxCommandChars || command.includes('\0'))
      throw new Error('INVALID_COMMAND: 1-' + LIMITS.maxCommandChars + ' characters, no NUL');
    if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > LIMITS.maxTimeoutSeconds)
      throw new Error('INVALID_TIMEOUT: 1-' + LIMITS.maxTimeoutSeconds + ' seconds');
    if (this.starting + this.running().length >= LIMITS.maxRunning) throw new Error('BUSY: ' + LIMITS.maxRunning + ' running commands maximum');
    this.starting++;
    try {
      const dir = await files.resolve(workspace.root, cwd, { allowRoot: true });
      if (!(await fsp.stat(dir)).isDirectory()) throw new Error('INVALID_CWD: directory required');
      this.prune();
      const id = randomUUID();
      const bwrap = findBwrap();
      if (!bwrap && allowUnsandboxed !== true) throw new Error('SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED: bubblewrap (/usr/bin/bwrap) is not installed, so the command would run WITHOUT a sandbox. Ask the user for permission first; only if they agree, call run_command again with allowUnsandboxed=true.');
      const argv = bwrap ? [bwrap, ...sandboxArgs(workspace.root, dir, os.homedir()), '--', SHELL, '-c', command] : [SHELL, '-c', command];
      const child = spawn(argv[0], argv.slice(1), { cwd: dir, env: childEnv(), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
      const job = { id, owner, workspaceId: workspace.id, child, pid: child.pid, output: '', truncated: false, outputChars: 0,
        done: false, exitCode: null, signal: null, reason: null, startedAt: Date.now(), endedAt: null, timer: null, killTimer: null, exitTimer: null };
      this.jobs.set(id, job);
      const append = s => {
        if (!s) return;
        job.outputChars += s.length;
        job.output += s;
        if (job.output.length > LIMITS.maxOutputChars) { job.output = job.output.slice(-LIMITS.maxOutputChars); job.truncated = true; }
      };
      for (const stream of [child.stdout, child.stderr]) {
        const decoder = new StringDecoder('utf8');
        stream.on('data', b => append(decoder.write(b)));
        stream.on('end', () => append(decoder.end()));
      }
      const finish = (code, signal) => {
        if (job.done) return;
        job.done = true; job.exitCode = code; job.signal = signal; job.endedAt = Date.now();
        clearTimeout(job.timer); clearTimeout(job.killTimer); clearTimeout(job.exitTimer);
        // Leftover members of the process group (e.g. background children holding no pipes) are cleaned up too.
        try { process.kill(-job.pid, 'SIGKILL'); } catch {}
        this.onEvent('command.finished', job);
      };
      child.on('error', e => { append('\n[spawn error] ' + e.message + '\n'); finish(null, null); });
      child.on('close', (code, signal) => finish(code, signal));
      // If an escaped background process (e.g. via setsid) keeps stdout/stderr open, 'close' never fires.
      // Finish shortly after the shell itself exits so the job does not stay "running" and hold a slot.
      child.on('exit', (code, signal) => {
        job.exitTimer = setTimeout(() => {
          if (job.done) return;
          append('\n[output closed: a background process kept the output pipe open]\n');
          child.stdout.destroy(); child.stderr.destroy();
          finish(code, signal);
        }, LIMITS.pipeGraceMs);
        job.exitTimer.unref?.();
      });
      job.timer = setTimeout(() => this.kill(job, 'timeout'), timeoutSeconds * 1000);
      job.timer.unref?.();
      this.onEvent('command.started', job);
      return { jobId: id, status: 'running', cwd: path.relative(workspace.root, dir) || '.', timeoutSeconds, sandboxed: !!bwrap };
    } finally { this.starting--; }
  }

  kill(job, reason) {
    if (!job || job.done) return false;
    if (!job.reason) job.reason = reason;
    try { process.kill(-job.pid, 'SIGTERM'); } catch {}
    clearTimeout(job.killTimer);
    job.killTimer = setTimeout(() => { if (!job.done) { try { process.kill(-job.pid, 'SIGKILL'); } catch {} } }, LIMITS.killGraceMs);
    job.killTimer.unref?.();
    return true;
  }

  owned(id, owner) {
    const job = typeof id === 'string' ? this.jobs.get(id) : null;
    // Jobs of other sessions are indistinguishable from unknown ids.
    if (!job || job.owner !== owner) throw new Error('JOB_NOT_FOUND');
    return job;
  }

  status(job, tailChars = LIMITS.maxOutputChars) {
    const output = job.output.slice(-Math.max(0, Math.min(tailChars, LIMITS.maxOutputChars)));
    return { jobId: job.id, status: job.done ? (job.reason ? 'killed' : 'exited') : (job.reason ? 'stopping' : 'running'),
      exitCode: job.exitCode, signal: job.signal, reason: job.reason, elapsedMs: (job.endedAt || Date.now()) - job.startedAt,
      output, outputTruncated: job.truncated || output.length < job.output.length, totalOutputChars: job.outputChars };
  }

  output(owner, id, { tailChars } = {}) { return this.status(this.owned(id, owner), tailChars); }
  cancel(owner, id) {
    const job = this.owned(id, owner);
    const requested = this.kill(job, 'cancelled');
    return { jobId: job.id, cancelRequested: requested, status: this.status(job, 0).status };
  }
  list(owner) { return [...this.jobs.values()].filter(j => j.owner === owner).map(j => { const s = this.status(j, 0); delete s.output; return s; }); }
  killWhere(predicate, reason) { let n = 0; for (const j of this.jobs.values()) if (!j.done && predicate(j) && this.kill(j, reason)) n++; return n; }
  killOwner(owner, reason = 'session_closed') { return this.killWhere(j => j.owner === owner, reason); }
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
