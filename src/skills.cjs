'use strict';
// Skills discovery and read-only access for the Linux bridge.
// A skill is a folder containing a SKILL.md (or skill.md) with YAML frontmatter
// (name / title / description / enabled). Skills are instruction+resource folders,
// NOT callable tools: the agent reads the SKILL.md and follows its guidance.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const MAX_SKILL_BYTES = 1024 * 1024;

// Validate the skill root, its ancestors and each requested component before reading.
// A lexical prefix check alone cannot stop symlink references escaping a skill folder.
function safeStat(target) {
  const absolute = path.resolve(target);
  let current = path.parse(absolute).root, st = fs.lstatSync(current);
  for (const component of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    st = fs.lstatSync(current);
    if (st.isSymbolicLink()) throw new Error('PATH_DENIED: symbolic links are not allowed in skill paths');
  }
  return st;
}

function readSafeText(target) {
  const st = safeStat(target);
  if (!st.isFile()) throw new Error('FILE_NOT_FOUND: regular skill file required');
  if (st.size > MAX_SKILL_BYTES) throw new Error('FILE_TOO_LARGE');
  let fd;
  try {
    fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const opened = fs.fstatSync(fd);
    if (!opened.isFile()) throw new Error('FILE_NOT_FOUND: regular skill file required');
    if (opened.size > MAX_SKILL_BYTES) throw new Error('FILE_TOO_LARGE');
    const buffer = Buffer.alloc(MAX_SKILL_BYTES + 1);
    let used = 0;
    while (used < buffer.length) {
      const bytes = fs.readSync(fd, buffer, used, buffer.length - used, null);
      if (!bytes) break;
      used += bytes;
    }
    if (used > MAX_SKILL_BYTES) throw new Error('FILE_TOO_LARGE');
    return buffer.subarray(0, used).toString('utf8');
  } catch (error) {
    if (error.code === 'ELOOP') throw new Error('PATH_DENIED: symbolic links are not allowed in skill paths');
    throw error;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}

function defaultGlobalSkillsDir() {
  if (process.env.LOCALBRIDGE_SKILLS_DIR) return process.env.LOCALBRIDGE_SKILLS_DIR;
  const data = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(data, 'localbridge-linux', 'skills');
}

// Minimal YAML-frontmatter parser: extracts name / title / description / enabled.
// Supports single-line values and indented continuation lines.
function parseFrontmatter(text) {
  const out = { name: null, title: null, description: null, enabled: true };
  const m = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return out;
  const lines = m[1].split(/\r?\n/);
  let key = null, buf = [];
  const flush = () => {
    if (key) {
      const val = buf.join('\n').trim();
      const clean = v => v.replace(/^["']|["']$/g, '').trim();
      if (key === 'name') out.name = clean(val);
      else if (key === 'title') out.title = clean(val);
      else if (key === 'description') out.description = clean(val);
      else if (key === 'enabled') out.enabled = /^(true|yes|1)$/i.test(val.trim());
    }
    key = null; buf = [];
  };
  for (const raw of lines) {
    const cont = raw.match(/^\s+(.*)$/);
    if (cont && key) { buf.push(cont[1]); continue; }
    const kv = raw.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) { flush(); key = kv[1].toLowerCase(); buf.push(kv[2]); }
  }
  flush();
  return out;
}

function skillFileName(dir) {
  for (const name of ['SKILL.md', 'skill.md']) {
    const target = path.join(dir, name);
    try { if (safeStat(target).isFile()) return target; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return null;
}

function discoverIn(rootDir) {
  const items = [];
  if (!rootDir) return items;
  let entries;
  try {
    if (!safeStat(rootDir).isDirectory()) return items;
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch { return items; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const dir = path.resolve(rootDir, e.name);
    let skillFile, meta;
    try {
      skillFile = skillFileName(dir);
      if (!skillFile) continue;
      meta = parseFrontmatter(readSafeText(skillFile));
    } catch { continue; } // Never read metadata through an unsafe or inaccessible path.
    const name = meta.name || e.name;
    items.push({
      name,
      title: meta.title || name,
      description: meta.description || '',
      scope: 'global',
      directory: dir,
      skillFile,
      loaded: true,
      enabled: meta.enabled !== false,
    });
  }
  return items;
}

// List skills from the global skills directory and (if present) the workspace .skills/ folder.
function listSkills(globalDir, workspaceRoot) {
  const global = [];
  try { global.push(...discoverIn(globalDir)); } catch { /* ignore unreadable global dir */ }
  const workspace = [];
  if (workspaceRoot) {
    try { workspace.push(...discoverIn(path.join(workspaceRoot, '.skills'))); } catch { /* ignore */ }
    for (const s of workspace) s.scope = 'workspace';
  }
  const skills = [...global, ...workspace];
  const enabled = skills.length === 0 ? true : skills.some(s => s.enabled);
  return { directory: globalDir, enabled, skills };
}

// Read a file inside a discovered skill folder (read-only). Defaults to SKILL.md. Refuses path traversal.
async function readSkillFile(globalDir, workspaceRoot, name, file = 'SKILL.md') {
  if (typeof file !== 'string' || !file || path.posix.isAbsolute(file) || path.win32.isAbsolute(file) ||
      /[\\\x00-\x1f]/.test(file) || file.split('/').some(component => !component || component === '.' || component === '..'))
    throw new Error('PATH_DENIED: a relative file inside the skill folder is required');
  const listing = listSkills(globalDir, workspaceRoot);
  const skill = listing.skills.find(s => s.name === name);
  if (!skill) throw new Error('SKILL_NOT_FOUND: ' + name);
  const target = file === 'SKILL.md' ? skill.skillFile : path.resolve(skill.directory, file);
  try { return { name, file: target, content: readSafeText(target) }; }
  catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw new Error('FILE_NOT_FOUND: ' + file);
    throw error;
  }
}

module.exports = { defaultGlobalSkillsDir, listSkills, readSkillFile, parseFrontmatter };
