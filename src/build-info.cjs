'use strict';
// A source snapshot, not a Git commit or an attestation of installed dependencies.
// Capture once on module load so later disk edits cannot relabel a running process.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const SOURCE_SCOPE = Object.freeze(['src/*.cjs', 'src/*.py', 'package.json', 'package-lock.json']);

function sourceSnapshot(root) {
  const sourceNames = fs.readdirSync(path.join(root, 'src')).filter(name => /\.(cjs|py)$/.test(name));
  const names = ['package.json', 'package-lock.json', ...sourceNames.map(name => 'src/' + name)].sort();
  const hash = crypto.createHash('sha256').update('localbridge-source-v1\0');
  for (const name of names) {
    const file = path.join(root, name);
    if (!fs.lstatSync(file).isFile()) throw new Error('SOURCE_SNAPSHOT_UNAVAILABLE');
    const bytes = fs.readFileSync(file);
    hash.update(JSON.stringify([name, bytes.length]) + '\n').update(bytes);
  }
  return { sourceId: 'sha256:' + hash.digest('hex'), sourceFileCount: names.length };
}
function auxiliarySnapshot(root) {
  function artifact(relative, python = false) {
    const result = { path: relative, sourceId: null, version: null };
    try {
      // The reference scripts are optional metadata, never execute them or follow symlinks.
      if (!fs.lstatSync(path.join(root, 'scripts')).isDirectory()) return result;
      const file = path.join(root, relative), st = fs.lstatSync(file);
      if (!st.isFile() || st.size > 1024 * 1024) return result;
      const bytes = fs.readFileSync(file);
      if (bytes.length > 1024 * 1024) return result;
      result.sourceId = 'sha256:' + crypto.createHash('sha256').update(bytes).digest('hex');
      if (python) result.version = bytes.toString('utf8').match(/^CLIENT_VERSION = "([0-9]+\.[0-9]+(?:\.[0-9]+)?)"$/m)?.[1] || null;
    } catch { /* Missing/unreadable optional metadata must not block the service. */ }
    return result;
  }
  return Object.freeze({ pythonClient: Object.freeze(artifact('scripts/arena-mcp.py', true)),
    controller: Object.freeze(artifact('scripts/lb')) });
}
const sourceSnapshotAt = new Date().toISOString();
let snapshot;
try { snapshot = sourceSnapshot(path.join(__dirname, '..')); }
catch { snapshot = { sourceId: null, sourceFileCount: 0 }; }
const buildInfo = Object.freeze({ ...snapshot, kind: 'startup-source-sha256', sourceSnapshotAt, nodeVersion: process.version,
  sourceScope: SOURCE_SCOPE, artifacts: auxiliarySnapshot(path.join(__dirname, '..')) });
module.exports = { sourceSnapshot, auxiliarySnapshot, buildInfo };
