'use strict';
// M2-B first slice: bounded text-file operations. All paths are relative to one workspace.
// These checks do NOT sandbox a separately authorized shell or hostile same-user processes.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_READ_BYTES = 512 * 1024;
const locks = new Set();
// .git is visible and writable (owner decision 2026-10-08). Other names below stay protected.
const forbidden = new Set(['.ssh', '.aws', '.azure', '.gnupg', 'node_modules', '.venv', '__pycache__']);
const sha = bytes => 'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex');
function parts(relative, allowRoot = false) {
  if (relative === '.' && allowRoot) return [];
  if (typeof relative !== 'string' || !relative || relative.length > 1024 ||
      path.posix.isAbsolute(relative) || path.win32.isAbsolute(relative) || /[\\\x00-\x1f]/.test(relative)) {
    throw new Error('PATH_DENIED: workspace-relative path required');
  }
  const p = relative.split('/');
  if (p.some(x => !x || x === '.' || x === '..' || x.endsWith(' ') || x.endsWith('.') ||
      forbidden.has(x.toLowerCase()) || /^\.env(?:\.|$)/i.test(x) ||
      /^(credentials|id_rsa|id_ed25519|\.netrc|\.git-credentials)$/i.test(x))) {
    throw new Error('PATH_DENIED: invalid or protected component');
  }
  return p;
}
async function resolve(root, relative, { allowRoot = false, createLast = false } = {}) {
  const p = parts(relative, allowRoot);
  const base = await fs.realpath(root);
  if (!(await fs.stat(base)).isDirectory()) throw new Error('WORKSPACE_NOT_DIRECTORY');
  let target = base;
  for (let i = 0; i < p.length; i++) {
    target = path.join(target, p[i]);
    try {
      const st = await fs.lstat(target);
      if (st.isSymbolicLink()) throw new Error('PATH_DENIED: symlink');
      if (i < p.length - 1 && !st.isDirectory()) throw new Error('PATH_DENIED: parent is not a directory');
    } catch (e) {
      if (e.code === 'ENOENT' && createLast && i === p.length - 1) break;
      throw e;
    }
  }
  const rel = path.relative(base, target);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) throw new Error('PATH_DENIED: outside workspace');
  return target;
}
async function listDirectory(root, relative = '.', { limit = 200, offset = 0 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500 || !Number.isInteger(offset) || offset < 0) throw new Error('INVALID_PAGINATION');
  const dir = await resolve(root, relative, { allowRoot: true });
  if (!(await fs.stat(dir)).isDirectory()) throw new Error('NOT_A_DIRECTORY');
  const entries = (await fs.readdir(dir, { withFileTypes: true }))
    .filter(e => { try { parts(e.name); return !e.isSymbolicLink(); } catch { return false; } })
    .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  return { path: relative, entries: entries.slice(offset, offset + limit).map(e => ({ name: e.name, type: e.isDirectory() ? 'directory' : e.isFile() ? 'file' : 'other' })),
    offset, totalEntries: entries.length, hasMore: offset + limit < entries.length };
}
async function readRaw(root, relative) {
  const target = await resolve(root, relative);
  const st = await fs.lstat(target);
  if (!st.isFile() || st.size > MAX_FILE_BYTES) throw new Error('FILE_LIMIT: regular file up to 4 MiB required');
  const bytes = await fs.readFile(target);
  if (bytes.length > MAX_FILE_BYTES || bytes.includes(0)) throw new Error('FILE_LIMIT: text file required');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('FILE_ENCODING: valid UTF-8 required'); }
  return { target, bytes, text, version: sha(bytes), mode: st.mode };
}
async function readFile(root, relative, { startLine = 1, endLine, maxBytes = MAX_READ_BYTES } = {}) {
  if (!Number.isInteger(startLine) || startLine < 1 || (endLine !== undefined && (!Number.isInteger(endLine) || endLine < startLine)) ||
      !Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_READ_BYTES) throw new Error('INVALID_READ_RANGE');
  const { text, bytes, version } = await readRaw(root, relative);
  const starts = text.length ? [0] : [];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n' && i + 1 < text.length) starts.push(i + 1);
  const totalLines = starts.length;
  const last = Math.min(endLine ?? totalLines, totalLines);
  let actualLast = startLine - 1, usedBytes = 0;
  for (let n = startLine; n <= last; n++) {
    const slice = text.slice(starts[n - 1], n < totalLines ? starts[n] : text.length);
    usedBytes += Buffer.byteLength(slice);
    if (usedBytes > maxBytes) {
      if (n === startLine) throw new Error('LINE_LIMIT: first selected line exceeds maxBytes');
      break;
    }
    actualLast = n;
  }
  const content = actualLast >= startLine ? text.slice(starts[startLine - 1], actualLast < totalLines ? starts[actualLast] : text.length) : '';
  const hasMore = actualLast < totalLines;
  return { path: relative, version, bytes: bytes.length, totalLines, startLine, endLine: actualLast, content, hasMore,
    nextStartLine: hasMore ? Math.max(startLine, actualLast + 1) : null };
}
async function writeFile(root, relative, content, expectedVersion) {
  if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_FILE_BYTES || content.includes('\0')) throw new Error('FILE_LIMIT: UTF-8 text up to 4 MiB required');
  if (expectedVersion !== 'new' && !/^sha256:[a-f0-9]{64}$/.test(expectedVersion || '')) throw new Error('VERSION_REQUIRED');
  const target = await resolve(root, relative, { createLast: true });
  if (locks.has(target)) throw new Error('FILE_BUSY');
  locks.add(target);
  let tmp;
  try {
    let previous = null, previousMode = 0o600;
    try {
      const st = await fs.lstat(target);
      if (!st.isFile() || st.isSymbolicLink()) throw new Error('PATH_DENIED: regular file required');
      if (st.size > MAX_FILE_BYTES) throw new Error('FILE_LIMIT');
      previousMode = st.mode & 0o777;
      previous = await fs.readFile(target);
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const currentVersion = previous === null ? 'new' : sha(previous);
    if (expectedVersion !== currentVersion) throw new Error('STALE_FILE: read current version before writing');
    await resolve(root, relative, { createLast: true });
    tmp = path.join(path.dirname(target), '.lb-' + crypto.randomUUID() + '.tmp');
    await fs.writeFile(tmp, content, { flag: 'wx', mode: 0o600 });
    if (previous !== null) await fs.chmod(tmp, previousMode);
    let now = null;
    try { now = await fs.readFile(target); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if ((now === null ? 'new' : sha(now)) !== currentVersion) throw new Error('STALE_FILE: changed while writing');
    await resolve(root, relative, { createLast: true });
    await fs.rename(tmp, target); tmp = null;
    return { path: relative, version: sha(Buffer.from(content)), bytes: Buffer.byteLength(content), created: previous === null };
  } finally { locks.delete(target); if (tmp) await fs.unlink(tmp).catch(() => {}); }
}
async function applyPatch(root, relative, expectedVersion, hunks, { dryRun = false } = {}) {
  if (typeof expectedVersion !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(expectedVersion) ||
      !Array.isArray(hunks) || !hunks.length || hunks.length > 50 || typeof dryRun !== 'boolean') throw new Error('INVALID_PATCH');
  const old = await readRaw(root, relative);
  if (old.version !== expectedVersion) throw new Error('STALE_FILE');
  let result = old.text;
  for (const h of hunks) {
    if (!h || typeof h.oldText !== 'string' || !h.oldText || typeof h.newText !== 'string' ||
        Buffer.byteLength(h.oldText) > 512 * 1024 || Buffer.byteLength(h.newText) > 512 * 1024) throw new Error('INVALID_PATCH_HUNK');
    const at = result.indexOf(h.oldText);
    if (at < 0 || result.indexOf(h.oldText, at + 1) >= 0) throw new Error('PATCH_CONFLICT: oldText must match exactly once');
    result = result.slice(0, at) + h.newText + result.slice(at + h.oldText.length);
    if (Buffer.byteLength(result) > MAX_FILE_BYTES) throw new Error('FILE_LIMIT');
  }
  const preview = { path: relative, previousVersion: old.version, proposedVersion: sha(Buffer.from(result)),
    bytesBefore: old.bytes.length, bytesAfter: Buffer.byteLength(result), hunksApplied: hunks.length };
  if (dryRun) return { ...preview, dryRun: true };
  if (result === old.text) return { ...preview, unchanged: true };
  const saved = await writeFile(root, relative, result, expectedVersion);
  return { ...preview, ...saved, dryRun: false };
}
module.exports = { MAX_FILE_BYTES, sha, parts, resolve, listDirectory, readFile, writeFile, applyPatch };
