'use strict';
// Private bounded result archive. No command text, credentials, environment or process restart.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ID = /^[a-zA-Z0-9_-]{1,80}$/;
const ARTIFACT = /^([a-zA-Z0-9_-]{1,80})\.(log|json|json\.tmp-[a-f0-9-]{36})$/;
const DEFAULTS = Object.freeze({ retentionMs: 24 * 3600000, totalBytes: 64 * 1024 * 1024, perJobBytes: 8 * 1024 * 1024, maxJobs: 200 });
const key = root => crypto.createHash('sha256').update(root).digest('hex');
const inside = (parent, child) => child === parent || child.startsWith(parent + path.sep);
function bootId() {
  try { return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch { return null; }
}
function startTime(pid) {
  const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
  return stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/)[19]; // Linux /proc field 22.
}
function ownerAlive(owner) {
  if (!Number.isInteger(owner.pid) || owner.pid <= 0) throw new Error('JOB_ARCHIVE_LOCKED');
  const currentBoot = bootId();
  if (currentBoot && typeof owner.bootId === 'string' && /^[a-f0-9-]{36}$/.test(owner.bootId) && owner.bootId !== currentBoot) return false;
  try {
    process.kill(owner.pid, 0);
    if (currentBoot && owner.bootId === currentBoot && typeof owner.startTime === 'string' && /^\d+$/.test(owner.startTime)) {
      try { if (startTime(owner.pid) !== owner.startTime) return false; }
      catch (e) { if (e.code === 'ENOENT' || e.code === 'ESRCH') return false; throw e; }
    }
    return true;
  } catch (e) { if (e.code === 'ESRCH') return false; throw e; }
}
class JobArchive {
  constructor(directory, options = {}) {
    this.directory = path.resolve(directory); this.limits = { ...DEFAULTS, ...options };
    for (const value of Object.values(this.limits)) if (!Number.isSafeInteger(value) || value <= 0) throw new Error('JOB_ARCHIVE_CONFIG_INVALID');
    if (this.limits.perJobBytes > this.limits.totalBytes) throw new Error('JOB_ARCHIVE_CONFIG_INVALID');
    this.metaReserve = Math.min(1024 * 1024, Math.floor(this.limits.perJobBytes / 4));
    this.records = new Map(); this.active = new Set(); this.available = false;
  }
  file(id, extension) { if (!ID.test(id)) throw new Error('JOB_NOT_FOUND'); return path.join(this.directory, id + extension); }
  overlaps(root) { return inside(root, this.directory) || inside(this.directory, root); }
  privateFile(file, maxBytes) {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink() || (st.mode & 0o077) || (process.getuid && st.uid !== process.getuid()) || st.size > maxBytes)
      throw new Error('JOB_ARCHIVE_INVALID');
    return st;
  }
  initialize(roots) {
    for (const root of roots) if (this.overlaps(root)) throw new Error('JOB_ARCHIVE_PATH_DENIED');
    let p = path.parse(this.directory).root;
    for (const segment of this.directory.slice(p.length).split(path.sep)) {
      p = path.join(p, segment);
      try { if (fs.lstatSync(p).isSymbolicLink()) throw new Error('JOB_ARCHIVE_PATH_DENIED'); }
      catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    fs.mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    const st = fs.lstatSync(this.directory);
    if (!st.isDirectory() || (st.mode & 0o077) || (process.getuid && st.uid !== process.getuid())) throw new Error('JOB_ARCHIVE_PERMISSIONS');
    // A second process must not evict another runtime's active logs or bypass its reservations.
    const lock = path.join(this.directory, '.lock');
    this.lockId = crypto.randomUUID();
    const currentBoot = bootId();
    const identity = { pid: process.pid, id: this.lockId, bootId: currentBoot, startTime: currentBoot ? startTime(process.pid) : null };
    const claim = () => fs.writeFileSync(lock, JSON.stringify(identity), { flag: 'wx', mode: 0o600 });
    try {
      claim();
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      // Serialize stale-lock reclamation too: two restarts must not unlink each other's new lock.
      const recovery = path.join(this.directory, '.lock-recovery');
      try { fs.writeFileSync(recovery, this.lockId, { flag: 'wx', mode: 0o600 }); }
      catch { throw new Error('JOB_ARCHIVE_LOCKED'); }
      try {
        try {
          this.privateFile(lock, 1024);
          const owner = JSON.parse(fs.readFileSync(lock, 'utf8'));
          if (ownerAlive(owner)) throw new Error('JOB_ARCHIVE_LOCKED');
          fs.unlinkSync(lock);
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
        claim();
      } finally { fs.unlinkSync(recovery); }
    }
    this.lockHeld = true;
    try {
      for (const name of fs.readdirSync(this.directory)) {
      if (!/^[a-zA-Z0-9_-]{1,80}\.json$/.test(name)) continue;
      const id = name.slice(0, -5), file = this.file(id, '.json');
      try {
        this.privateFile(file, this.metaReserve);
        const record = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (record.version !== 1 || record.jobId !== id || typeof record.workspaceId !== 'string' || !ID.test(record.workspaceId) ||
            typeof record.runtimeInstanceId !== 'string' || !ID.test(record.runtimeInstanceId) ||
            !/^[a-f0-9]{64}$/.test(record.workspaceKey) || !Number.isFinite(record.createdAt) || record.createdAt <= 0 ||
            typeof record.truncated !== 'boolean' || !Number.isSafeInteger(record.totalBytes) || record.totalBytes < 0) continue;
        record.logBytes = this.privateFile(this.file(id, '.log'), this.limits.perJobBytes).size;
        record.bytes = record.logBytes + fs.statSync(file).size;
        record.totalBytes = Math.max(record.logBytes, Number.isSafeInteger(record.totalBytes) ? record.totalBytes : 0);
        this.records.set(id, record);
      } catch { /* Corrupt/incomplete records are never promoted to completed jobs. */ }
      }
      this.available = true; this.cleanup();
    } catch (e) { this.close(); throw e; }
  }
  close() {
    this.available = false;
    if (!this.lockHeld) return;
    try {
      const lock = path.join(this.directory, '.lock'); this.privateFile(lock, 1024);
      if (JSON.parse(fs.readFileSync(lock, 'utf8')).id === this.lockId) fs.unlinkSync(lock);
    } catch { /* Leave an unverifiable lock in place; never delete somebody else's lock. */ }
    this.lockHeld = false;
  }
  budget() {
    let bytes = 0;
    for (const record of this.records.values()) bytes += this.active.has(record.jobId) ? this.limits.perJobBytes : record.bytes;
    // Count crash leftovers too; never make quota accounting depend on parseable metadata alone.
    for (const name of fs.readdirSync(this.directory)) {
      const match = name.match(ARTIFACT);
      if (match && (!this.records.has(match[1]) || match[2].startsWith('json.tmp-'))) bytes += this.privateFile(path.join(this.directory, name), this.limits.perJobBytes).size;
    }
    return bytes;
  }
  remove(record) {
    for (const extension of ['.json', '.log']) fs.rmSync(this.file(record.jobId, extension), { force: true });
    this.records.delete(record.jobId);
  }
  cleanup(reserve = 0) {
    if (!this.available) return;
    const oldest = [...this.records.values()].filter(r => !this.active.has(r.jobId)).sort((a, b) => a.createdAt - b.createdAt);
    for (const r of oldest) if (Date.now() - r.createdAt > this.limits.retentionMs) this.remove(r);
    for (const r of oldest) {
      if (this.budget() + reserve <= this.limits.totalBytes && this.records.size + (reserve ? 1 : 0) <= this.limits.maxJobs) break;
      if (this.records.has(r.jobId)) this.remove(r);
    }
    // Only stale, recognized crash artifacts in this private archive directory are removed.
    for (const name of fs.readdirSync(this.directory)) {
      const match = name.match(ARTIFACT);
      if (match && (!this.records.has(match[1]) || match[2].startsWith('json.tmp-'))) {
        const file = path.join(this.directory, name), st = this.privateFile(file, this.limits.perJobBytes);
        if (Date.now() - st.mtimeMs > this.limits.retentionMs) fs.rmSync(file);
      }
    }
  }
  open(workspace, id, runtimeInstanceId) {
    if (!this.available) throw new Error('JOB_ARCHIVE_UNAVAILABLE: command was not started');
    if (this.overlaps(workspace.root))
      throw new Error('JOB_ARCHIVE_UNAVAILABLE: archive overlaps workspace; command was not started');
    this.cleanup(this.limits.perJobBytes);
    if (this.budget() + this.limits.perJobBytes > this.limits.totalBytes || this.records.size >= this.limits.maxJobs)
      throw new Error('JOB_ARCHIVE_FULL: command was not started');
    const record = { version: 1, jobId: id, workspaceId: workspace.id, workspaceKey: key(workspace.root), runtimeInstanceId,
      createdAt: Date.now(), snapshot: null, logBytes: 0, totalBytes: 0, truncated: false, bytes: 0 };
    const initialData = JSON.stringify(record), initialMetadataBytes = Buffer.byteLength(initialData);
    if (initialMetadataBytes > this.metaReserve) throw new Error('JOB_ARCHIVE_UNAVAILABLE: metadata budget too small; command was not started');
    let fd;
    try {
      fd = fs.openSync(this.file(id, '.log'), 'wx', 0o600);
      fs.writeFileSync(this.file(id, '.json'), initialData, { flag: 'wx', mode: 0o600 });
    } catch (e) {
      if (fd !== undefined) {
        try { fs.closeSync(fd); fs.rmSync(this.file(id, '.log'), { force: true }); } catch {}
        if (e.code !== 'EEXIST') { try { fs.rmSync(this.file(id, '.json'), { force: true }); } catch {} }
      }
      throw new Error('JOB_ARCHIVE_UNAVAILABLE: command was not started');
    }
    this.records.set(id, record); this.active.add(id);
    const session = { state: 'writing', append: text => {
      if (!this.active.has(id)) return;
      const bytes = Buffer.from(text); record.totalBytes += bytes.length;
      if (session.state === 'failed' || record.truncated) return;
      let count = Math.min(bytes.length, this.limits.perJobBytes - this.metaReserve - record.logBytes);
      // Never end a retained log in the middle of a UTF-8 character.
      while (count > 0 && count < bytes.length && (bytes[count] & 0xc0) === 0x80) count--;
      if (count < bytes.length) record.truncated = true;
      try {
        let written = 0;
        while (written < count) {
          const n = fs.writeSync(fd, bytes, written, count - written);
          if (n <= 0) throw new Error('JOB_ARCHIVE_WRITE_FAILED');
          written += n;
        }
        record.logBytes += written;
      } catch { session.state = 'failed'; }
    }, finish: snapshot => {
      let temporary;
      try {
        if (session.state === 'failed') throw new Error('JOB_ARCHIVE_WRITE_FAILED');
        fs.fsyncSync(fd);
        const saved = snapshot ? { ...snapshot, archiveState: record.truncated ? 'truncated' : 'complete' } : null;
        record.snapshot = saved;
        const data = JSON.stringify(record);
        // Include both old and new metadata during the atomic replace in the per-job budget.
        if (Buffer.byteLength(data) + initialMetadataBytes > this.metaReserve) throw new Error('JOB_ARCHIVE_METADATA_LIMIT');
        temporary = this.file(id, '.json.tmp-' + crypto.randomUUID());
        fs.writeFileSync(temporary, data, { flag: 'wx', mode: 0o600 });
        fs.renameSync(temporary, this.file(id, '.json')); temporary = null;
        record.bytes = fs.statSync(this.file(id, '.log')).size + Buffer.byteLength(data);
        session.state = record.truncated ? 'truncated' : 'complete';
      } catch { record.snapshot = null; session.state = 'failed'; }
      finally {
        try { fs.closeSync(fd); } catch { session.state = 'failed'; record.snapshot = null; }
        this.active.delete(id);
        if (temporary) { try { fs.rmSync(temporary, { force: true }); } catch {} }
        if (session.state === 'failed') {
          try { record.bytes = fs.statSync(this.file(id, '.log')).size + fs.statSync(this.file(id, '.json')).size; }
          catch { record.bytes = this.limits.perJobBytes; }
        }
      }
      return session.state;
    } };
    return session;
  }
  matching(workspace, { prune = true } = {}) {
    if (!this.available) return [];
    if (prune) this.cleanup();
    return [...this.records.values()].filter(r => r.workspaceId === workspace.id && r.workspaceKey === key(workspace.root));
  }
  read(workspace, id, offset, limit, options) {
    const record = this.matching(workspace, options).find(r => r.jobId === id);
    if (!record) throw new Error('JOB_NOT_FOUND');
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 4 || limit > 65536) throw new Error('INVALID_LOG_RANGE');
    const file = this.file(id, '.log'), size = this.privateFile(file, this.limits.perJobBytes).size;
    if (offset > size) throw new Error('INVALID_LOG_RANGE: offset exceeds stored log');
    const fd = fs.openSync(file, 'r'), buffer = Buffer.alloc(Math.min(limit + 3, size - offset));
    try { fs.readSync(fd, buffer, 0, buffer.length, offset); } finally { fs.closeSync(fd); }
    if (buffer.length && (buffer[0] & 0xc0) === 0x80) throw new Error('INVALID_LOG_RANGE: use nextOffset from the previous page');
    let end = Math.min(limit, buffer.length);
    while (end > 0 && end < buffer.length && (buffer[end] & 0xc0) === 0x80) end--;
    return { content: buffer.subarray(0, end).toString('utf8'), offset, nextOffset: offset + end,
      hasMore: offset + end < size, storedBytes: size, totalBytes: record.totalBytes, truncated: record.truncated,
      completedResultAvailable: record.snapshot?.completed === true, totalBytesKnown: this.active.has(id) || record.snapshot?.completed === true,
      sourceRuntimeInstanceId: record.runtimeInstanceId };
  }
}
module.exports = { JobArchive, DEFAULTS, archiveWorkspaceKey: key, archiveJobId: id => typeof id === 'string' && ID.test(id) };
