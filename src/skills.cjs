'use strict';
// Skills discovery and read-only access for the Linux bridge.
// A skill is a folder containing a SKILL.md (or skill.md) with YAML frontmatter
// (name / title / description / enabled). Skills are instruction+resource folders,
// NOT callable tools: the agent reads the SKILL.md and follows its guidance.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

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
  const a = path.join(dir, 'SKILL.md');
  if (fs.existsSync(a)) return a;
  const b = path.join(dir, 'skill.md');
  return fs.existsSync(b) ? b : null;
}

function discoverIn(rootDir) {
  const items = [];
  if (!rootDir || !fs.existsSync(rootDir)) return items;
  let entries;
  try { entries = fs.readdirSync(rootDir, { withFileTypes: true }); } catch { return items; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const dir = path.join(rootDir, e.name);
    const skillFile = skillFileName(dir);
    if (!skillFile) continue;
    let meta = { name: null, title: null, description: '', enabled: true };
    try { meta = parseFrontmatter(fs.readFileSync(skillFile, 'utf8')); } catch { /* keep defaults */ }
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
  const listing = listSkills(globalDir, workspaceRoot);
  const skill = listing.skills.find(s => s.name === name);
  if (!skill) throw new Error('SKILL_NOT_FOUND: ' + name);
  const base = skill.directory;
  const rel = String(file).replace(/\\/g, '/').replace(/^\/+/, '');
  const target = path.resolve(base, rel);
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error('PATH_TRAVERSAL');
  let st;
  try { st = fs.statSync(target); } catch { throw new Error('FILE_NOT_FOUND: ' + file); }
  if (!st.isFile()) throw new Error('FILE_NOT_FOUND: ' + file);
  if (st.size > 1024 * 1024) throw new Error('FILE_TOO_LARGE');
  return { name, file: target, content: await fsp.readFile(target, 'utf8') };
}

module.exports = { defaultGlobalSkillsDir, listSkills, readSkillFile, parseFrontmatter };
