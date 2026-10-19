'use strict';
// Bounded code search. Literal by default. isRegex=true compiles a JavaScript RegExp and runs it in a worker
// thread with a time limit, so a catastrophic pattern cannot block the bridge. .gitignore files are honored
// unless respectGitignore=false.
const fs = require('node:fs/promises');
const path = require('node:path');
const wt = require('node:worker_threads');
const { parts, resolve, decodeUtf8 } = require('./files.cjs');
const excludedDirs = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', 'build', 'dist', 'out', 'target', '.cache']);
const MAX_VISITED = 25000;
const MAX_IGNORE_BYTES = 256 * 1024;
const REGEX_TIMEOUT_MS = 3000;
const MAX_REGEX_CHARS = 500;

function glob(pattern) {
  if (typeof pattern !== 'string' || !pattern || pattern.length > 256 || pattern[0] === '/' || pattern.includes('\\') ||
      pattern.split('/').some(x => x === '..') || /[\x00-\x1f]/.test(pattern)) throw new Error('INVALID_GLOB');
  let out = '^';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') {
      if (pattern[i + 1] === '*') {
        i++;
        if (pattern[i + 1] === '/') { i++; out += '(?:.*/)?'; }
        else out += '.*';
      } else out += '[^/]*';
    } else if (c === '?') out += '[^/]';
    else out += /[.()+^${}|\[\]\\]/.test(c) ? '\\' + c : c;
  }
  return new RegExp(out + '$');
}
function patternsToRegex(patterns) {
  if (!Array.isArray(patterns) || !patterns.length || patterns.length > 20) throw new Error('INVALID_GLOBS');
  return patterns.map(glob);
}

// ---- .gitignore (simplified gitignore semantics: last matching rule wins; '!' negates; trailing '/' = directories only;
// a pattern with '/' before its end is anchored to the .gitignore's directory; otherwise it matches the entry name).
function escapeRe(c) { return /[.*+?^${}()|[\]\\\/]/.test(c) ? '\\' + c : c; }
function gitGlobToRegex(g) {
  let out = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        if (g[i + 2] === '/') { out += '(?:.*/)?'; i += 2; }
        else if (i + 2 >= g.length) { out += '.*'; i += 1; }
        else { out += '[^/]*'; i += 1; }
      } else out += '[^/]*';
    } else if (c === '?') out += '[^/]';
    else if (c === '\\' && i + 1 < g.length) out += escapeRe(g[++i]);
    else if (c === '[') {
      const close = g.indexOf(']', i + 2);
      if (close < 0) out += '\\[';
      else { out += '[' + g.slice(i + 1, close).replace(/^!/, '^').replace(/\\/g, '\\\\') + ']'; i = close; }
    } else out += escapeRe(c);
  }
  return out;
}
function parseGitignore(text, base) {
  const rules = [];
  for (const raw of String(text).split(/\r?\n/)) {
    let line = raw.replace(/(?<!\\)\s+$/, '');
    if (!line || line.startsWith('#')) continue;
    let negate = false;
    if (line.startsWith('!')) { negate = true; line = line.slice(1); }
    else if (line.startsWith('\\!') || line.startsWith('\\#')) line = line.slice(1);
    let dirOnly = false;
    if (line.endsWith('/')) { dirOnly = true; line = line.replace(/\/+$/, ''); }
    if (!line) continue;
    const anchored = line.includes('/');
    if (line.startsWith('/')) line = line.slice(1);
    if (!line) continue;
    let re;
    try { re = new RegExp('^' + gitGlobToRegex(line) + '$'); } catch { continue; }
    rules.push({ base, negate, dirOnly, anchored, re });
  }
  return rules;
}
function ignoredBy(rules, wsRel, isDir) {
  let ignored = false;
  for (const r of rules) {
    if (r.dirOnly && !isDir) continue;
    let sub;
    if (r.base === '') sub = wsRel;
    else if (wsRel.startsWith(r.base + '/')) sub = wsRel.slice(r.base.length + 1);
    else continue;
    const target = r.anchored ? sub : sub.slice(sub.lastIndexOf('/') + 1);
    if (r.re.test(target)) ignored = !r.negate;
  }
  return ignored;
}
async function loadRules(absDir, wsDir) {
  let st;
  try { st = await fs.lstat(path.join(absDir, '.gitignore')); } catch { return []; }
  if (!st.isFile() || st.size > MAX_IGNORE_BYTES) return [];
  return parseGitignore(await fs.readFile(path.join(absDir, '.gitignore'), 'utf8'), wsDir);
}
// Rules from ancestors of the scan base (the base's own .gitignore is loaded when the directory is entered).
async function ancestorRules(root, wsBase) {
  if (!wsBase) return [];
  const realRoot = await fs.realpath(root);
  let rules = await loadRules(realRoot, '');
  let rel = '';
  for (const seg of wsBase.split('/').slice(0, -1)) {
    rel = rel ? rel + '/' + seg : seg;
    rules = rules.concat(await loadRules(path.join(realRoot, rel), rel));
  }
  return rules;
}

async function scan(root, subdir, visitor, { maxDepth = 20, maxVisited = MAX_VISITED, timeoutMs = 5000, ignore = true } = {}) {
  if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 40 || !Number.isInteger(maxVisited) || maxVisited < 1 || maxVisited > MAX_VISITED ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000 || typeof ignore !== 'boolean') throw new Error('INVALID_SCAN_LIMITS');
  const base = await resolve(root, subdir, { allowRoot: true });
  if (!(await fs.stat(base)).isDirectory()) throw new Error('NOT_A_DIRECTORY');
  const wsBase = subdir === '.' ? '' : subdir;
  const deadline = Date.now() + timeoutMs;
  const stack = [{ absolute: base, relative: '', ws: wsBase, depth: 0, rules: ignore ? await ancestorRules(root, wsBase) : [] }];
  let visited = 0, truncated = false, reason = null;
  const skipped = { skippedProtected: 0, skippedGitignored: 0, skippedExcluded: 0, skippedSymlinks: 0 };
  while (stack.length) {
    if (Date.now() > deadline || visited >= maxVisited) { truncated = true; reason = Date.now() > deadline ? 'TIME_LIMIT' : 'VISIT_LIMIT'; break; }
    const dir = stack.pop();
    const rules = ignore ? dir.rules.concat(await loadRules(dir.absolute, dir.ws)) : [];
    const entries = await fs.readdir(dir.absolute, { withFileTypes: true });
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (let i = entries.length - 1; i >= 0; i--) {
      if (Date.now() > deadline || visited >= maxVisited) { truncated = true; reason = Date.now() > deadline ? 'TIME_LIMIT' : 'VISIT_LIMIT'; break; }
      const e = entries[i];
      visited++;
      // Each encountered entry has one exclusion reason. A skipped directory counts once;
      // its descendants are deliberately not traversed or included in these counters.
      if (e.isSymbolicLink()) { skipped.skippedSymlinks++; continue; }
      if (e.isDirectory() && excludedDirs.has(e.name.toLowerCase())) { skipped.skippedExcluded++; continue; }
      try { parts(e.name); } catch { skipped.skippedProtected++; continue; }
      const rel = dir.relative ? dir.relative + '/' + e.name : e.name;
      const wsRel = dir.ws ? dir.ws + '/' + e.name : e.name;
      if (ignore && ignoredBy(rules, wsRel, e.isDirectory())) { skipped.skippedGitignored++; continue; }
      if (e.isDirectory()) {
        if (dir.depth < maxDepth) stack.push({ absolute: path.join(dir.absolute, e.name), relative: rel, ws: wsRel, depth: dir.depth + 1, rules });
        else { truncated = true; reason = reason || 'DEPTH_LIMIT'; }
      } else if (e.isFile()) {
        const keepGoing = await visitor(path.join(dir.absolute, e.name), rel);
        if (keepGoing === false) return { visited, ...skipped, truncated: true, reason: 'RESULT_LIMIT' };
      }
    }
  }
  return { visited, ...skipped, truncated, reason };
}

async function findFiles(root, { path: subdir = '.', patterns = ['**/*'], maxResults = 200, maxDepth = 20, respectGitignore = true } = {}) {
  const regs = patternsToRegex(patterns);
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 1000 || typeof respectGitignore !== 'boolean') throw new Error('INVALID_RESULT_LIMIT');
  const files = [];
  const scanResult = await scan(root, subdir, async (_absolute, rel) => {
    if (regs.some(re => re.test(rel))) files.push(subdir === '.' ? rel : subdir + '/' + rel);
    return files.length < maxResults;
  }, { maxDepth, ignore: respectGitignore });
  return { files, ...scanResult };
}

function runRegexInWorker(root, opts) {
  return new Promise((done, fail) => {
    const worker = new wt.Worker(__filename, { workerData: { lbSearch: true, root, opts: { ...opts, _inWorker: true } } });
    const timer = setTimeout(() => { worker.terminate(); fail(new Error('REGEX_TIMEOUT: pattern ran longer than ' + REGEX_TIMEOUT_MS + ' ms; simplify it')); }, REGEX_TIMEOUT_MS);
    worker.once('message', m => { clearTimeout(timer); worker.terminate(); m.ok ? done(m.result) : fail(new Error(m.error)); });
    worker.once('error', e => { clearTimeout(timer); fail(e); });
  });
}

async function searchFiles(root, { path: subdir = '.', pattern, include = ['**/*'], caseSensitive = false,
  maxResults = 100, maxDepth = 20, contextLines = 0, isRegex = false, respectGitignore = true, _inWorker = false } = {}) {
  if (typeof pattern !== 'string' || !pattern || pattern.length > 1000 || typeof caseSensitive !== 'boolean' || typeof isRegex !== 'boolean' ||
      typeof respectGitignore !== 'boolean' || !Number.isInteger(maxResults) || maxResults < 1 || maxResults > 500 ||
      !Number.isInteger(contextLines) || contextLines < 0 || contextLines > 3) throw new Error('INVALID_SEARCH');
  if (isRegex && !_inWorker) {
    if (pattern.length > MAX_REGEX_CHARS) throw new Error('INVALID_REGEX: pattern longer than ' + MAX_REGEX_CHARS + ' characters');
    try { new RegExp(pattern, caseSensitive ? '' : 'i'); } catch (e) { throw new Error('INVALID_REGEX: ' + e.message); }
    return runRegexInWorker(root, { path: subdir, pattern, include, caseSensitive, maxResults, maxDepth, contextLines, isRegex, respectGitignore });
  }
  const regs = patternsToRegex(include);
  let matchLine;
  if (isRegex) {
    const matcher = new RegExp(pattern, caseSensitive ? '' : 'i');
    matchLine = line => matcher.test(line);
  } else {
    const needle = caseSensitive ? pattern : pattern.toLocaleLowerCase('en-US');
    matchLine = line => (caseSensitive ? line : line.toLocaleLowerCase('en-US')).includes(needle);
  }
  const matches = [];
  let skippedLarge = 0, skippedBinary = 0;
  const scanResult = await scan(root, subdir, async (absolute, rel) => {
    if (!regs.some(re => re.test(rel))) return true;
    let st;
    try { st = await fs.lstat(absolute); } catch (e) { if (e.code === 'ENOENT') return true; throw e; }
    if (!st.isFile() || st.size > 2 * 1024 * 1024) { skippedLarge++; return true; }
    const buf = await fs.readFile(absolute);
    if (buf.length > 2 * 1024 * 1024 || buf.includes(0)) { skippedBinary++; return true; }
    let text;
    try { text = decodeUtf8(buf); } catch { skippedBinary++; return true; }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (!matchLine(lines[i])) continue;
      matches.push({ path: subdir === '.' ? rel : subdir + '/' + rel, line: i + 1, text: lines[i].slice(0, 1000),
        ...(contextLines ? { before: lines.slice(Math.max(0, i - contextLines), i).map(x => x.slice(0, 1000)),
          after: lines.slice(i + 1, i + contextLines + 1).map(x => x.slice(0, 1000)) } : {}) });
      if (matches.length >= maxResults) return false;
    }
    return true;
  }, { maxDepth, ignore: respectGitignore });
  return { matches, skippedLarge, skippedBinary, ...scanResult };
}

// Worker entry point for regex searches.
if (!wt.isMainThread && wt.workerData && wt.workerData.lbSearch) {
  searchFiles(wt.workerData.root, wt.workerData.opts).then(
    result => wt.parentPort.postMessage({ ok: true, result }),
    e => wt.parentPort.postMessage({ ok: false, error: e.message }));
}

module.exports = { glob, findFiles, searchFiles, parseGitignore, gitGlobToRegex, ignoredBy };
