'use strict';
// Durable development progress, separate from command processes and project files.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const ID = /^[a-zA-Z0-9_-]{1,80}$/;
const STATUSES = ['pending', 'in_progress', 'blocked', 'completed', 'failed', 'cancelled'];
const MAX_BYTES = 65536;
const MAX_TASKS = 200;

class TaskStore {
  constructor(directory) { this.directory = path.resolve(directory); this.locks = new Set(); }
  async init() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const st = await fs.lstat(this.directory);
    if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077) ||
        (process.getuid && st.uid !== process.getuid())) throw new Error('TASK_STORE_PERMISSIONS');
  }
  file(workspaceId, taskId) {
    if (!ID.test(workspaceId || '') || !ID.test(taskId || '')) throw new Error('INVALID_TASK_ID');
    return path.join(this.directory, workspaceId + '.' + taskId + '.json');
  }
  async get(workspaceId, taskId) {
    await this.init();
    const file = this.file(workspaceId, taskId);
    let st;
    try { st = await fs.lstat(file); } catch (e) { if (e.code === 'ENOENT') throw new Error('TASK_NOT_FOUND'); throw e; }
    if (!st.isFile() || st.isSymbolicLink() || st.size > MAX_BYTES || (st.mode & 0o077) ||
        (process.getuid && st.uid !== process.getuid())) throw new Error('TASK_STORE_INVALID');
    const task = JSON.parse(await fs.readFile(file, 'utf8'));
    if (task.workspaceId !== workspaceId || task.taskId !== taskId || !Number.isSafeInteger(task.revision) ||
        task.revision < 1 || !STATUSES.includes(task.status)) throw new Error('TASK_STORE_INVALID');
    return task;
  }
  async list(workspaceId, { offset = 0, limit = 50 } = {}) {
    if (!ID.test(workspaceId || '') || !Number.isInteger(offset) || offset < 0 ||
        !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('INVALID_TASK_PAGINATION');
    await this.init();
    const names = (await fs.readdir(this.directory)).filter(n => n.startsWith(workspaceId + '.') && n.endsWith('.json'));
    if (names.length > MAX_TASKS) throw new Error('TASK_STORE_LIMIT');
    const tasks = [];
    for (const name of names) {
      const taskId = name.slice(workspaceId.length + 1, -5);
      if (!ID.test(taskId)) continue;
      const task = await this.get(workspaceId, taskId);
      tasks.push({ taskId, title: task.title, status: task.status, revision: task.revision, updatedAt: task.updatedAt });
    }
    tasks.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.taskId.localeCompare(b.taskId));
    return { tasks: tasks.slice(offset, offset + limit), total: tasks.length, offset, hasMore: offset + limit < tasks.length };
  }
  async save(workspaceId, taskId, expectedRevision, changes) {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error('INVALID_TASK_REVISION');
    const file = this.file(workspaceId, taskId);
    if (this.locks.has(file)) throw new Error('TASK_BUSY');
    this.locks.add(file);
    let temp;
    try {
      await this.init();
      let previous = null;
      try { previous = await this.get(workspaceId, taskId); } catch (e) { if (e.message !== 'TASK_NOT_FOUND') throw e; }
      if ((previous?.revision || 0) !== expectedRevision) throw new Error('STALE_TASK: read the latest revision');
      if (!previous && (await this.list(workspaceId, { limit: 1 })).total >= MAX_TASKS) throw new Error('TASK_STORE_LIMIT');
      const fields = ['title', 'status', 'summary', 'completedSteps', 'nextSteps', 'jobIds'];
      if (!changes || Object.keys(changes).some(k => !fields.includes(k))) throw new Error('INVALID_TASK_FIELDS');
      const task = { ...(previous || { title: '', status: 'pending', summary: '', completedSteps: [], nextSteps: [], jobIds: [] }), ...changes,
        taskId, workspaceId, revision: expectedRevision + 1, updatedAt: new Date().toISOString() };
      if (typeof task.title !== 'string' || !task.title.trim() || task.title.length > 200 ||
          !STATUSES.includes(task.status) || typeof task.summary !== 'string' || task.summary.length > 10000) throw new Error('INVALID_TASK_FIELDS');
      for (const key of ['completedSteps', 'nextSteps', 'jobIds']) {
        if (!Array.isArray(task[key]) || task[key].length > 100 ||
            task[key].some(v => typeof v !== 'string' || v.length > (key === 'jobIds' ? 80 : 1000))) throw new Error('INVALID_TASK_FIELDS');
      }
      const body = JSON.stringify(task, null, 2) + '\n';
      if (Buffer.byteLength(body) > MAX_BYTES) throw new Error('TASK_STORE_LIMIT');
      temp = file + '.tmp-' + crypto.randomUUID();
      await fs.writeFile(temp, body, { flag: 'wx', mode: 0o600 });
      let latest = null;
      try { latest = await this.get(workspaceId, taskId); } catch (e) { if (e.message !== 'TASK_NOT_FOUND') throw e; }
      if ((latest?.revision || 0) !== expectedRevision) throw new Error('STALE_TASK');
      await fs.rename(temp, file); temp = null;
      return task;
    } finally { this.locks.delete(file); if (temp) await fs.unlink(temp).catch(() => {}); }
  }
  async plan(workspaceId, taskId) {
    const task = await this.get(workspaceId, taskId);
    const clean = text => text.replace(/[\r\n]/g, ' ');
    const bullet = list => list.length ? list.map(s => '- ' + clean(s)).join('\n') : '- 暂无';
    return { taskId, revision: task.revision, content: '# ' + clean(task.title) + '\n\n状态：' + task.status +
      '\n更新时间：' + task.updatedAt + '\n\n' + task.summary + '\n\n## 已完成\n\n' + bullet(task.completedSteps) +
      '\n\n## 下一步\n\n' + bullet(task.nextSteps) + '\n',
      instruction: 'Read PROJECT_PLAN.md and its latest file version before merging this progress; preserve unrelated user content.' };
  }
}
module.exports = { TaskStore, STATUSES };
