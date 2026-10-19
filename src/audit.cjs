'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const MAX_AUDIT_BYTES = 2 * 1024 * 1024;
function defaultAuditPath() { return path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state'), 'localbridge-linux', 'audit.jsonl'); }
function within(parent, target) { const rel = path.relative(parent, target); return !rel || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)); }
class AuditLog {
  constructor(file = defaultAuditPath()) { this.file = path.resolve(file); this.queue = Promise.resolve(); }
  async checkLocation(roots) {
    const parent = path.dirname(this.file);
    for (const root of roots) if (within(root, parent) || within(root, this.file)) throw new Error('AUDIT_PATH_DENIED: audit must be outside shared workspaces');
    await fs.mkdir(parent, { recursive: true, mode: 0o700 });
    const actual = await fs.realpath(parent);
    for (const root of roots) if (within(root, actual)) throw new Error('AUDIT_PATH_DENIED: audit must be outside shared workspaces');
    const st = await fs.stat(actual);
    if (process.platform === 'linux' && ((st.mode & 0o077) !== 0 || st.uid !== process.getuid())) throw new Error('AUDIT_PERMISSIONS: owner-only directory required');
    return actual;
  }
  async record({ event, workspaceId = null, tool = null, outcome = null, ms = null, requestId = null, jobId = null, taskId = null }) {
    // Whitelisted metadata only: never record tool arguments, file content, command text, token or URL.
    if (typeof event !== 'string' || !/^[a-z.]{1,50}$/.test(event) ||
        (workspaceId !== null && !/^[a-zA-Z0-9_-]{1,80}$/.test(workspaceId)) ||
        (tool !== null && !/^[a-z_]{1,80}$/.test(tool)) ||
        [requestId, jobId, taskId].some(id => id !== null && (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)))) throw new Error('AUDIT_INVALID_EVENT');
    const row = JSON.stringify({ time: new Date().toISOString(), event, workspaceId, tool, outcome, ms,
      ...(requestId ? { requestId } : {}), ...(jobId ? { jobId } : {}), ...(taskId ? { taskId } : {}) }) + '\n';
    const job = this.queue.catch(() => {}).then(async () => {
      const dir = path.dirname(this.file);
      const stDir = await fs.lstat(dir);
      if (!stDir.isDirectory() || stDir.isSymbolicLink() || (process.platform === 'linux' && ((stDir.mode & 0o077) !== 0 || stDir.uid !== process.getuid()))) throw new Error('AUDIT_PERMISSIONS');
      try {
        const st = await fs.lstat(this.file);
        if (!st.isFile() || st.isSymbolicLink() || (process.platform === 'linux' && ((st.mode & 0o077) !== 0 || st.uid !== process.getuid()))) throw new Error('AUDIT_PERMISSIONS');
        if (st.size + Buffer.byteLength(row) > MAX_AUDIT_BYTES) await fs.rename(this.file, this.file + '.previous');
      } catch (e) { if (e.code !== 'ENOENT') throw e; }
      await fs.writeFile(this.file, row, { flag: 'a', mode: 0o600 });
    });
    this.queue = job.catch(() => {});
    return job;
  }
}
module.exports = { AuditLog, defaultAuditPath };
