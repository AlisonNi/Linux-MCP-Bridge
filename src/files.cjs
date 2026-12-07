'use strict';
// M2-B first slice: bounded text-file operations. All paths are relative to one workspace.
// These checks do NOT sandbox a separately authorized shell or hostile same-user processes.
const fs = require('node:fs/promises');
const path = require('node:path');
const { constants, linkSync, unlinkSync } = require('node:fs');
const crypto = require('node:crypto');
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_READ_BYTES = 512 * 1024;
const locks = new Set();
// .git is visible and writable (owner decision 2026-10-08). Other names below stay protected.
const forbidden = new Set(['.ssh', '.aws', '.azure', '.gnupg', 'node_modules', '.venv', '__pycache__']);
const sha = bytes => 'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex');
// Shared by file reads/patches and search (including regex workers).
// ignoreBOM=true disables BOM consumption, retaining U+FEFF in the decoded text.
function decodeUtf8(bytes) { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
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
async function resolve(root, relative, { allowRoot = false, createLast = false, allowMissingParents = false } = {}) {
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
      if (e.code === 'ENOENT' && (allowMissingParents || (createLast && i === p.length - 1))) {
        target = path.join(base, ...p);
        break;
      }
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
  const page = [];
  for (const e of entries.slice(offset, offset + limit)) {
    let st;
    try { st = await fs.lstat(path.join(dir, e.name)); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    // A directory entry replaced by a symlink during listing stays excluded.
    if (st.isSymbolicLink()) continue;
    page.push({ name: e.name, type: st.isDirectory() ? 'directory' : st.isFile() ? 'file' : 'other',
      size: st.size, mtime: st.mtime.toISOString(), isSymlink: false });
  }
  return { path: relative, entries: page,
    offset, totalEntries: entries.length, hasMore: offset + limit < entries.length };
}
async function readRaw(root, relative) {
  const target = await resolve(root, relative);
  const st = await fs.lstat(target);
  if (st.isDirectory()) {
    const e = new Error('EISDIR: read_file requires a regular text file, not a directory');
    e.code = 'EISDIR';
    throw e;
  }
  if (!st.isFile() || st.size > MAX_FILE_BYTES) throw new Error('FILE_LIMIT: regular file up to 4 MiB required');
  const bytes = await fs.readFile(target);
  return decodeRaw(target, bytes, st.mode);
}
function decodeRaw(target, bytes, mode) {
  if (bytes.length > MAX_FILE_BYTES || bytes.includes(0)) throw new Error('FILE_LIMIT: text file required');
  let text;
  try { text = decodeUtf8(bytes); }
  catch { throw new Error('FILE_ENCODING: valid UTF-8 required'); }
  return { target, bytes, text, version: sha(bytes), mode };
}
function lineEnding(text) {
  let lf = false, crlf = false, bareCr = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\r') {
      if (text[i + 1] === '\n') { crlf = true; i++; }
      else bareCr = true;
    } else if (text[i] === '\n') lf = true;
  }
  return bareCr || (lf && crlf) ? 'mixed' : crlf ? 'crlf' : lf ? 'lf' : 'none';
}
async function readFile(root, relative, { startLine = 1, endLine, maxBytes = MAX_READ_BYTES } = {}, load = readRaw) {
  if (!Number.isInteger(startLine) || startLine < 1 || (endLine !== undefined && (!Number.isInteger(endLine) || endLine < startLine)) ||
      !Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_READ_BYTES) {
    const error = new Error('INVALID_READ_RANGE: startLine/endLine are 1-based, endLine must be >= startLine, and maxBytes must be 1..524288');
    error.details = { fields: ['startLine', 'endLine', 'maxBytes'], constraint: 'endLine >= startLine; 1 <= maxBytes <= 524288' };
    throw error;
  }
  const { text, bytes, version } = await load(root, relative);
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
  const rangeStatus = totalLines === 0 ? 'empty-file' : startLine > totalLines ? 'beyond-eof' : 'content';
  return { path: relative, version, bytes: bytes.length, totalLines, rangeStatus, lineEnding: lineEnding(text), hasUtf8Bom: text.startsWith('\ufeff'), startLine, endLine: actualLast, content, hasMore,
    nextStartLine: hasMore ? Math.max(startLine, actualLast + 1) : null };
}
async function createParentDirectories(root, relative) {
  const parentParts = parts(relative).slice(0, -1);
  for (let i = 0; i < parentParts.length; i++) {
    const parent = parentParts.slice(0, i + 1).join('/');
    const target = await resolve(root, parent, { createLast: true });
    try { await fs.mkdir(target, { mode: 0o700 }); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
    // Resolve again rather than accepting EEXIST: it may be a file or symlink.
    await resolve(root, parent);
    if (!(await fs.lstat(target)).isDirectory()) throw new Error('PATH_DENIED: parent is not a directory');
  }
}
async function writeFile(root, relative, content, expectedVersion, { createParents = false } = {}) {
  if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_FILE_BYTES || content.includes('\0')) throw new Error('FILE_LIMIT: UTF-8 text up to 4 MiB required');
  if (expectedVersion !== 'new' && !/^sha256:[a-f0-9]{64}$/.test(expectedVersion || '')) throw new Error('VERSION_REQUIRED');
  if (typeof createParents !== 'boolean') throw new Error('INVALID_WRITE_OPTIONS: createParents must be boolean');
  // Validate every component before creating anything, including protected names after missing parents.
  const target = await resolve(root, relative, { createLast: true, allowMissingParents: createParents });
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
    if (createParents) await createParentDirectories(root, relative);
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
const rootFdPath = handle => '/proc/self/fd/' + handle.fd;
async function withSharedRoot(scope, action) {
  await scope.verifyAcl();
  const root = await fs.open(scope.root, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    await scope.verifyRootHandle(root);
    return await action(root);
  } finally { await root.close(); }
}
function singlePart(relative) {
  const names = parts(relative);
  if (names.length !== 1) throw new Error('PATH_DENIED: trusted-group file operations require a root-level path');
  return names[0];
}
async function openSharedFile(root, name, scope) {
  const target = path.join(rootFdPath(root), name);
  const handle = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = await handle.stat({ bigint: true });
    scope.validateObject(st);
    if (!st.isFile() || st.dev !== scope.dev || st.size > BigInt(MAX_FILE_BYTES))
      throw new Error('PATH_DENIED: trusted-group regular file required');
    await scope.verifyObjectAcl('/proc/' + process.pid + '/fd/' + handle.fd);
    return { handle, st, target };
  } catch (error) { await handle.close(); throw error; }
}
async function sharedRaw(root, name, scope) {
  const { handle, st, target } = await openSharedFile(root, name, scope);
  try {
    const buffer = Buffer.alloc(MAX_FILE_BYTES + 1);
    let bytesRead = 0;
    while (bytesRead < buffer.length) {
      const result = await handle.read(buffer, bytesRead, buffer.length - bytesRead, bytesRead);
      if (!result.bytesRead) break;
      bytesRead += result.bytesRead;
    }
    return { ...decodeRaw(target, buffer.subarray(0, bytesRead), Number(st.mode)), stat: st };
  } finally { await handle.close(); }
}
async function readSharedFile(scope, relative, options) {
  const name = singlePart(relative);
  return withSharedRoot(scope, root => readFile(scope.root, relative, options, () => sharedRaw(root, name, scope)));
}
async function writeSharedFile(scope, relative, content, expectedVersion, { createParents = false } = {}) {
  const name = singlePart(relative);
  if (createParents) throw new Error('PATH_DENIED: use create_directory for trusted-group directories');
  if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_FILE_BYTES || content.includes('\0'))
    throw new Error('FILE_LIMIT: UTF-8 text up to 4 MiB required');
  if (expectedVersion !== 'new')
    throw new Error('PATH_DENIED: trusted-group publication requires expectedVersion=new');
  const lock = path.join(scope.root, name);
  if (locks.has(lock)) throw new Error('FILE_BUSY');
  locks.add(lock);
  try {
    return await withSharedRoot(scope, async root => {
      const target = path.join(rootFdPath(root), name);
      // The workspace parent is protected from group writes. Stage on the
      // same mount and keep peers out until the directory entry is published.
      const stage = path.join(path.dirname(scope.root), '.lb-stage-' + crypto.randomUUID());
      await fs.mkdir(stage, { mode: 0o700 });
      const staged = path.join(stage, 'file');
      try {
        const stageStat = await fs.lstat(stage, { bigint: true });
        if (!stageStat.isDirectory() || stageStat.uid !== BigInt(process.geteuid()) || (stageStat.mode & 0o777n) !== 0o700n)
          throw new Error('PATH_DENIED: private staging required');
        const handle = await fs.open(staged, 'wx', 0o600);
        try {
          const st = await handle.stat({ bigint: true });
          if (st.dev !== scope.dev) throw new Error('PATH_DENIED: staging must be on the workspace filesystem');
          await handle.writeFile(content);
          await handle.chown(process.geteuid(), scope.gid);
          await handle.chmod(0o660);
          scope.validateObject(await handle.stat({ bigint: true }));
          await scope.verifyObjectAcl('/proc/' + process.pid + '/fd/' + handle.fd);
          await handle.sync();
        } finally { await handle.close(); }
        await scope.verifyRootHandle(root);
        try { linkSync(staged, target); }
        catch (error) { if (error.code === 'EEXIST') throw new Error('STALE_FILE: target already exists'); throw error; }
        unlinkSync(staged);
        return { path: relative, version: sha(Buffer.from(content)), bytes: Buffer.byteLength(content), created: true };
      } finally {
        await fs.unlink(staged).catch(error => { if (error.code !== 'ENOENT') throw error; });
        await fs.rmdir(stage);
      }
    });
  } finally { locks.delete(lock); }
}
async function createSharedDirectory(scope, relative) {
  const name = singlePart(relative);
  return withSharedRoot(scope, async root => {
    const target = path.join(rootFdPath(root), name);
    await fs.mkdir(target, { mode: 0o770 });
    const handle = await fs.open(target, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try {
      scope.validateObject(await handle.stat({ bigint: true }));
      await scope.verifyObjectAcl('/proc/' + process.pid + '/fd/' + handle.fd, true);
    } finally { await handle.close(); }
    return { path: relative, created: true };
  });
}
const MAX_CANDIDATE_LINES = 10;
function textMatches(text, needle) {
  if (!needle) return { count: 0, lines: [], truncated: false };
  let count = 0, cursor = 0, line = 1;
  const lines = [];
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
    count++;
    if (lines.length < MAX_CANDIDATE_LINES) {
      for (; cursor < at; cursor++) if (text[cursor] === '\n') line++;
      lines.push(line);
    }
  }
  return { count, lines, truncated: count > MAX_CANDIDATE_LINES };
}
function conflictDetails(text, oldText, hunkIndex, exact) {
  let candidates = exact, diagnostics = [];
  if (exact.count === 0) {
    const normalizedText = text.replace(/\r\n/g, '\n');
    const normalizedOld = oldText.replace(/\r\n/g, '\n');
    const endings = textMatches(normalizedText, normalizedOld);
    if (endings.count) {
      candidates = endings;
      diagnostics.push('LINE_ENDING_MISMATCH');
    } else {
      const whitespace = textMatches(normalizedText.replace(/^[\t ]+/gm, ''), normalizedOld.replace(/^[\t ]+/gm, ''));
      if (whitespace.count) {
        candidates = whitespace;
        diagnostics.push('LEADING_WHITESPACE_MISMATCH');
        if (oldText.includes('\r\n') !== text.includes('\r\n')) diagnostics.push('LINE_ENDING_MISMATCH');
      } else {
        const anchor = normalizedOld.split('\n').find(s => s.trim());
        if (anchor) {
          const lines = normalizedText.split('\n');
          let count = 0;
          const candidateLines = [];
          for (let i = 0; i < lines.length; i++) if (lines[i].trim() === anchor.trim()) {
            count++;
            if (candidateLines.length < MAX_CANDIDATE_LINES) candidateLines.push(i + 1);
          }
          candidates = { count, lines: candidateLines, truncated: count > MAX_CANDIDATE_LINES };
        }
        diagnostics.push('CONTEXT_MISMATCH');
        if (hunkIndex > 1) diagnostics.push('CHECK_EARLIER_HUNKS');
      }
    }
  }
  return { hunkIndex, matchCount: exact.count, candidateLines: candidates.lines,
    candidateLinesTruncated: candidates.truncated, lineEnding: lineEnding(text), diagnostics };
}
function patchError(code, message, details) {
  const e = new Error(code + ': ' + message);
  e.details = details;
  return e;
}
async function applyPatch(root, relative, expectedVersion, hunks, { dryRun = false } = {}) {
  if (typeof expectedVersion !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(expectedVersion) ||
      !Array.isArray(hunks) || !hunks.length || hunks.length > 50 || typeof dryRun !== 'boolean') throw new Error('INVALID_PATCH');
  const old = await readRaw(root, relative);
  if (old.version !== expectedVersion) throw new Error('STALE_FILE');
  let result = old.text;
  for (let i = 0; i < hunks.length; i++) {
    const h = hunks[i], hunkIndex = i + 1;
    if (!h || typeof h.oldText !== 'string' || !h.oldText || typeof h.newText !== 'string' ||
        Buffer.byteLength(h.oldText) > 512 * 1024 || Buffer.byteLength(h.newText) > 512 * 1024) {
      const emptyAnchor = h && h.oldText === '';
      throw patchError('INVALID_PATCH_HUNK', emptyAnchor
        ? 'hunk ' + hunkIndex + ' oldText must not be empty; insert using a non-empty anchor and include it in newText'
        : 'hunk ' + hunkIndex + ' requires non-empty oldText and string newText, each up to 512 KiB',
      { hunkIndex, matchCount: 0, candidateLines: [], candidateLinesTruncated: false,
        lineEnding: lineEnding(result), diagnostics: [emptyAnchor ? 'USE_NON_EMPTY_ANCHOR' : 'INVALID_HUNK_FIELDS'] });
    }
    const exact = textMatches(result, h.oldText);
    const at = result.indexOf(h.oldText);
    if (exact.count !== 1) throw patchError('PATCH_CONFLICT',
      'hunk ' + hunkIndex + ' oldText has ' + exact.count + ' exact matches; ' +
      (exact.count ? 'add surrounding context to match exactly once' : 'read the exact file text and check line endings, whitespace, and earlier hunks'),
      conflictDetails(result, h.oldText, hunkIndex, exact));
    result = result.slice(0, at) + h.newText + result.slice(at + h.oldText.length);
    if (Buffer.byteLength(result) > MAX_FILE_BYTES) throw new Error('FILE_LIMIT');
  }
  const preview = { path: relative, previousVersion: old.version, proposedVersion: sha(Buffer.from(result)),
    bytesBefore: old.bytes.length, bytesAfter: Buffer.byteLength(result), hunksApplied: hunks.length };
  if (dryRun) return { ...preview, dryRun: true };
  if (result === old.text) return { ...preview, unchanged: true, version: old.version };
  const saved = await writeFile(root, relative, result, expectedVersion);
  return { ...preview, ...saved, dryRun: false };
}
module.exports = { MAX_FILE_BYTES, sha, decodeUtf8, parts, resolve, listDirectory, readFile, writeFile, applyPatch, readSharedFile, writeSharedFile, createSharedDirectory };
