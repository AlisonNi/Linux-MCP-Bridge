'use strict';
// Read-only Git metadata/diff helpers. No shell, hooks, external diff, pager or network.
const { spawn } = require('node:child_process');
const path = require('node:path');
const { resolve, parts } = require('./files.cjs');
const MAX_OUTPUT = 256 * 1024;
async function git(cwd, args, limit = MAX_OUTPUT) {
  return new Promise((resolveResult, reject) => {
    const env = { PATH: process.env.PATH || '/usr/bin:/bin', HOME: process.env.HOME || '',
      LANG: 'C.UTF-8', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat',
      GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
    // `--` terminates options but still allows Git pathspec magic/globs.
    const child = spawn('git', ['--no-pager', '--literal-pathspecs', '-C', cwd, '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
      '-c', 'diff.external=', '-c', 'submodule.recurse=false', ...args],
    { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let output = '', error = '', settled = false;
    function finish(err, result) { if (settled) return; settled = true; clearTimeout(timer); err ? reject(err) : resolveResult(result); }
    const timer = setTimeout(() => { child.kill(); finish(new Error('GIT_TIMEOUT')); }, 8000);
    child.stdout.on('data', b => { output += b.toString('utf8'); if (Buffer.byteLength(output) > limit) { child.kill(); finish(new Error('GIT_OUTPUT_LIMIT: narrow the requested path')); } });
    child.stderr.on('data', b => { error = (error + b.toString('utf8')).slice(-1500); });
    child.on('error', e => finish(new Error('GIT_EXEC_FAILED: ' + e.code)));
    child.on('close', code => code === 0 ? finish(null, output) : finish(new Error('GIT_ERROR: ' + error.trim().slice(0, 500))));
  });
}
async function repo(root, relative = '.') {
  const cwd = await resolve(root, relative, { allowRoot: true });
  const top = (await git(cwd, ['rev-parse', '--show-toplevel'])).trim();
  const base = await resolve(root, '.', { allowRoot: true });
  const fromBase = path.relative(base, top);
  if (fromBase === '..' || fromBase.startsWith('..' + path.sep) || path.isAbsolute(fromBase)) throw new Error('GIT_REPOSITORY_OUTSIDE_WORKSPACE');
  return { cwd, repoRoot: top, relativeRoot: fromBase || '.' };
}
async function gitStatus(root, { path: relative = '.' } = {}) {
  const r = await repo(root, relative);
  const output = await git(r.cwd, ['status', '--short', '--untracked-files=normal']);
  return { repository: r.relativeRoot, status: output, clean: output.length === 0 };
}
async function gitDiff(root, { path: relative = '.', file, staged = false } = {}) {
  if (typeof staged !== 'boolean') throw new Error('INVALID_DIFF');
  const r = await repo(root, relative);
  const args = ['diff', '--no-ext-diff', '--no-textconv', '--no-renames'];
  if (staged) args.push('--cached');
  args.push('--');
  if (file !== undefined) {
    parts(file); // file may not exist yet (e.g. deleted tracked file), but traversal is forbidden.
    args.push(file);
  }
  const output = await git(r.cwd, args);
  return { repository: r.relativeRoot, staged, file: file || null, diff: output, diffEmpty: output.length === 0, clean: output.length === 0 };
}
module.exports = { gitStatus, gitDiff };
