'use strict';
const { spawnSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const path = require('node:path');

const cwd = path.resolve(__dirname, '..');
const files = readdirSync(path.join(cwd, 'test'))
  .filter(name => name.endsWith('.test.cjs')).sort();
// Native control fixtures launch real role processes and assert fixed
// protocol deadlines. Run them without other test files competing for CPU.
const timingSensitive = name => /^(?:worker-|native-)/.test(name) ||
  name === 'p4-mcp-sdk-conformance.test.cjs';
const groups = [
  ['parallel', 4, files.filter(name => !timingSensitive(name))],
  ['native lifecycle', 1, files.filter(timingSensitive)]
];

for (const [label, concurrency, tests] of groups) {
  if (!tests.length) continue;
  console.log(`LocalBridge tests: ${label} (${tests.length} files, concurrency ${concurrency})`);
  const result = spawnSync(process.execPath, [
    '--test', `--test-concurrency=${concurrency}`, '--test-reporter=spec',
    ...tests.map(name => path.join('test', name))
  ], { cwd, stdio: 'inherit' });
  if (result.error || result.status === null) {
    console.error(result.error || `Test runner terminated by ${result.signal}`);
    process.exitCode = 1;
    break;
  }
  if (result.status !== 0) process.exitCode = 1;
}
