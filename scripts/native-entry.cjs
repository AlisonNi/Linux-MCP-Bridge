'use strict';
// Local CLI for explicit Native entry lifecycle (scripts/lb native-*).
// Default ordinary-Jobs and Prototype opt-in paths are unchanged.
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { defaultConfigPath } = require('../src/config.cjs');
const { createSystemdInstanceDriver } = require('../src/worker-systemd.cjs');
const {
  NATIVE_ENTRY_ACK, BOUNDARY,
  inspectNativeEntry, startNativeEntry, stopNativeEntry, handoffNativeEntry, restartNativeEntry,
  listNativeEntryJobs, readNativeEntryJob
} = require('../src/native-entry.cjs');

const fail = code => { throw Object.assign(new Error(code), { code }); };
const USAGE = [
  'Usage:',
  '  scripts/lb native-start --workspace <id> --transport-dir <abs-dir> --ack ' + NATIVE_ENTRY_ACK + ' [--config <abs-file>] [--entry-dir <abs-dir>] [--duration-ms <ms>]',
  '  scripts/lb native-status [--entry-dir <abs-dir>]',
  '  scripts/lb native-stop [--entry-dir <abs-dir>] [--request-id <uuid>] [--wait-ms <ms>]',
  '  scripts/lb native-panic [--entry-dir <abs-dir>] [--request-id <uuid>] [--wait-ms <ms>]',
  '  scripts/lb native-handoff [--entry-dir <abs-dir>] [--request-id <uuid>] [--wait-ms <ms>]',
  '  scripts/lb native-restart --workspace <id> --transport-dir <abs-dir> --ack ' + NATIVE_ENTRY_ACK + ' [--config <abs-file>] [--entry-dir <abs-dir>] [--duration-ms <ms>] [--wait-ms <ms>]',
  '  scripts/lb native-jobs [--entry-dir <abs-dir>]',
  '  scripts/lb native-job <jobId> [--entry-dir <abs-dir>] [--log-offset <n>] [--log-bytes <n>]'
].join('\n');

function defaultEntryDir() {
  const base = process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  return path.join(base, 'localbridge-linux', 'native-entry');
}

function parseFlags(args, allowed) {
  const out = new Map();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (['--public', '--named', '--funnel'].includes(flag)) fail('NATIVE_ENTRY_PUBLIC_REFUSED');
    if (!allowed.includes(flag) || out.has(flag) || i + 1 >= args.length) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
    const val = args[++i];
    if (!val || val.startsWith('--')) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
    out.set(flag, val);
  }
  return out;
}

function intFlag(map, name, fallback) {
  if (!map.has(name)) return fallback;
  const raw = map.get(name);
  if (!/^\d+$/.test(raw)) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
  return n;
}

function defaultBindManager({ registry }) {
  const command = promisify(execFile);
  const driver = createSystemdInstanceDriver({
    registry, command, nativeProduct: true, stagedGuardPolicy: true, allowStop: false,
    startupAbortAdapter: true, startupAbortCommand: command, startupAbortQuery: command
  });
  return { driver, command };
}

async function runCli(argv, { bindManager = defaultBindManager, publishReady } = {}) {
  const [sub, ...rest] = argv;
  if (!sub || sub === '--help' || sub === '-h') return { usage: USAGE, ...BOUNDARY };
  if (sub === 'status') {
    const flags = parseFlags(rest, ['--entry-dir']);
    return inspectNativeEntry({ entryDir: flags.get('--entry-dir') || defaultEntryDir() });
  }
  if (sub === 'start' || sub === 'restart') {
    const allowed = ['--workspace', '--transport-dir', '--ack', '--config', '--entry-dir', '--duration-ms', ...(sub === 'restart' ? ['--wait-ms'] : [])];
    const flags = parseFlags(rest, allowed);
    const options = {
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      configPath: flags.get('--config') || process.env.LOCALBRIDGE_CONFIG_PATH || defaultConfigPath(),
      workspaceId: flags.get('--workspace'),
      transportDirectory: flags.get('--transport-dir'),
      ack: flags.get('--ack'),
      durationMs: intFlag(flags, '--duration-ms', undefined),
      ...(sub === 'restart' ? { stopWaitMs: intFlag(flags, '--wait-ms', 30000) } : {})
    };
    const hooks = { bindManager, ...(publishReady ? { publishReady } : {}) };
    return sub === 'start' ? startNativeEntry(options, hooks) : restartNativeEntry(options, hooks);
  }
  if (sub === 'stop' || sub === 'panic') {
    const flags = parseFlags(rest, ['--entry-dir', '--request-id', '--wait-ms']);
    return stopNativeEntry({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      reason: sub,
      ...(flags.has('--request-id') ? { operationId: flags.get('--request-id') } : {}),
      waitMs: intFlag(flags, '--wait-ms', 30000)
    });
  }
  if (sub === 'handoff') {
    const flags = parseFlags(rest, ['--entry-dir', '--request-id', '--wait-ms']);
    return handoffNativeEntry({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      ...(flags.has('--request-id') ? { operationId: flags.get('--request-id') } : {}),
      waitMs: intFlag(flags, '--wait-ms', 30000)
    });
  }
  if (sub === 'jobs') {
    const flags = parseFlags(rest, ['--entry-dir']);
    return listNativeEntryJobs({ entryDir: flags.get('--entry-dir') || defaultEntryDir() });
  }
  if (sub === 'job') {
    const [jobId, ...flagArgs] = rest;
    if (!jobId || jobId.startsWith('--')) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
    const flags = parseFlags(flagArgs, ['--entry-dir', '--log-offset', '--log-bytes']);
    return readNativeEntryJob({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      jobId,
      logOffset: intFlag(flags, '--log-offset', undefined),
      logBytes: intFlag(flags, '--log-bytes', undefined)
    });
  }
  fail('NATIVE_ENTRY_OPTIONS_REFUSED');
}

async function main(argv) {
  const stdout = process.stdout;
  stdout.on('error', () => {});
  const write = value => new Promise((resolve, reject) => {
    stdout.write(JSON.stringify(value) + '\n', err => err ? reject(err) : resolve());
  });
  try {
    const result = await runCli(argv, { publishReady: write });
    if (result.usage) { console.log(result.usage); return; }
    await write(result);
    if (['unverified', 'failed'].includes(result.state) || result.ownerOutcome?.phase === 'unverified') process.exitCode = 2;
  } catch (error) {
    const code = error.code || error.message || 'NATIVE_ENTRY_UNVERIFIED';
    console.error(JSON.stringify({ state: 'failed', code, ...BOUNDARY }));
    process.exitCode = 2;
  }
}

if (require.main === module) void main(process.argv.slice(2));
module.exports = { runCli, defaultEntryDir };
