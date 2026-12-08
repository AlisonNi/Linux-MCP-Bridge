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
  inspectNativeEntry, preflightNativeEntry, startNativeEntry, stopNativeEntry, handoffNativeEntry, restartNativeEntry,
  listNativeEntryJobs, readNativeEntryJob,
  prepareNativeTransport, serveNativeEntryArchive, resolveNativeEntryUrl, inspectNativeEntryEvidence
} = require('../src/native-entry.cjs');

const fail = code => { throw Object.assign(new Error(code), { code }); };
const USAGE = [
  'Usage:',
  '  scripts/lb native-build-transport <abs-dir>',
  '  scripts/lb native-check --workspace <id> --transport-dir <abs-dir> [--config <abs-file>] [--entry-dir <abs-dir>]',
  '  scripts/lb native-start --workspace <id> --transport-dir <abs-dir> --ack ' + NATIVE_ENTRY_ACK + ' [--config <abs-file>] [--entry-dir <abs-dir>] [--port <0..65535>] [--duration-ms <ms>]',
  '  scripts/lb native-status [--entry-dir <abs-dir>] [--config <abs-file>]',
  '  scripts/lb native-url [--entry-dir <abs-dir>] [--config <abs-file>] [--port <1..65535>] [--origin <https://host>]',
  '  scripts/lb native-evidence [--entry-dir <abs-dir>] [--config <abs-file>] [--port <1..65535>] [--probe <rel-path>] [--capture-protocol]',
  '  scripts/lb native-stop [--entry-dir <abs-dir>] [--request-id <uuid>] [--wait-ms <ms>]',
  '  scripts/lb native-panic [--entry-dir <abs-dir>] [--request-id <uuid>] [--wait-ms <ms>]',
  '  scripts/lb native-handoff [--entry-dir <abs-dir>] [--request-id <uuid>] [--wait-ms <ms>]',
  '  scripts/lb native-restart --workspace <id> --transport-dir <abs-dir> --ack ' + NATIVE_ENTRY_ACK + ' [--config <abs-file>] [--entry-dir <abs-dir>] [--port <0..65535>] [--duration-ms <ms>] [--wait-ms <ms>]',
  '  scripts/lb native-archive-mcp --ack ' + NATIVE_ENTRY_ACK + ' [--entry-dir <abs-dir>] [--config <abs-file>] [--port <0..65535>] [--duration-ms <ms>]',
  '  scripts/lb native-jobs [--entry-dir <abs-dir>] [--config <abs-file>]',
  '  scripts/lb native-job <jobId> [--entry-dir <abs-dir>] [--config <abs-file>] [--log-offset <n>] [--log-bytes <n>]'
].join('\n');

function defaultEntryDir() {
  const base = process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  return path.join(base, 'localbridge-linux', 'native-entry');
}

function parseFlags(args, allowed, booleanFlags = []) {
  const out = new Map();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (['--public', '--named', '--funnel'].includes(flag)) fail('NATIVE_ENTRY_PUBLIC_REFUSED');
    if (booleanFlags.includes(flag)) {
      if (out.has(flag)) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
      out.set(flag, true);
      continue;
    }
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

async function runCli(argv, { bindManager = defaultBindManager, publishReady, signal } = {}) {
  const [sub, ...rest] = argv;
  if (!sub || sub === '--help' || sub === '-h') return { usage: USAGE, ...BOUNDARY };
  if (sub === 'build-transport') {
    if (rest.length !== 1 || !rest[0] || rest[0].startsWith('--')) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
    return prepareNativeTransport({ transportDirectory: rest[0] });
  }
  if (sub === 'check') {
    const flags = parseFlags(rest, ['--workspace', '--transport-dir', '--config', '--entry-dir']);
    await require('../src/public.cjs').assertRuntimeTrust();
    const result = await preflightNativeEntry({
      workspaceId: flags.get('--workspace'),
      transportDirectory: flags.get('--transport-dir'),
      configPath: flags.get('--config') || process.env.LOCALBRIDGE_CONFIG_PATH || defaultConfigPath(),
      entryDir: flags.get('--entry-dir') || defaultEntryDir()
    });
    const uid = process.getuid();
    const manager = await promisify(execFile)('/usr/bin/systemctl', ['--user', 'show', '-p', 'Version'], {
      timeout: 2000, maxBuffer: 4096, encoding: 'utf8',
      env: { PATH: '/usr/bin:/bin', XDG_RUNTIME_DIR: '/run/user/' + uid,
        DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/' + uid + '/bus' }
    }).catch(error => {
      if (error.killed && error.signal === 'SIGTERM' && error.code === null)
        fail('NATIVE_ENTRY_MANAGER_TIMEOUT');
      fail('NATIVE_ENTRY_MANAGER_COMMAND_FAILED');
    });
    const version = /^Version=([0-9][A-Za-z0-9.+~_-]*)$/m.exec(manager.stdout)?.[1];
    if (!version) fail('NATIVE_ENTRY_MANAGER_VERSION_INVALID');
    return { ...result, systemdUserManager: version };
  }
  if (sub === 'status') {
    const flags = parseFlags(rest, ['--entry-dir', '--config']);
    return inspectNativeEntry({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      ...(flags.has('--config') ? { configPath: flags.get('--config') } : {})
    });
  }
  if (sub === 'url') {
    const flags = parseFlags(rest, ['--entry-dir', '--config', '--port', '--origin']);
    return resolveNativeEntryUrl({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      ...(flags.has('--config') ? { configPath: flags.get('--config') } : {}),
      port: intFlag(flags, '--port', undefined),
      ...(flags.has('--origin') ? { origin: flags.get('--origin') } : {})
    });
  }
  if (sub === 'evidence') {
    const flags = parseFlags(rest, ['--entry-dir', '--config', '--port', '--probe'], ['--capture-protocol']);
    return inspectNativeEntryEvidence({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      ...(flags.has('--config') ? { configPath: flags.get('--config') } : {}),
      port: intFlag(flags, '--port', undefined),
      ...(flags.has('--probe') ? { probePath: flags.get('--probe') } : {}),
      captureProtocol: flags.get('--capture-protocol') === true
    });
  }
  if (sub === 'start' || sub === 'restart') {
    const allowed = ['--workspace', '--transport-dir', '--ack', '--config', '--entry-dir', '--port', '--duration-ms', ...(sub === 'restart' ? ['--wait-ms'] : [])];
    const flags = parseFlags(rest, allowed);
    const options = {
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      configPath: flags.get('--config') || process.env.LOCALBRIDGE_CONFIG_PATH || defaultConfigPath(),
      workspaceId: flags.get('--workspace'),
      transportDirectory: flags.get('--transport-dir'),
      ack: flags.get('--ack'),
      port: intFlag(flags, '--port', 0),
      durationMs: intFlag(flags, '--duration-ms', undefined),
      ...(sub === 'restart' ? { stopWaitMs: intFlag(flags, '--wait-ms', 30000) } : {})
    };
    const hooks = { bindManager, ...(publishReady ? { publishReady } : {}) };
    return sub === 'start' ? startNativeEntry(options, hooks) : restartNativeEntry(options, hooks);
  }
  if (sub === 'archive-mcp') {
    const flags = parseFlags(rest, ['--ack', '--entry-dir', '--config', '--port', '--duration-ms']);
    return serveNativeEntryArchive({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      ...(flags.has('--config') ? { configPath: flags.get('--config') } : {}),
      port: intFlag(flags, '--port', undefined),
      durationMs: intFlag(flags, '--duration-ms', undefined),
      ack: flags.get('--ack')
    }, { ...(publishReady ? { publishReady } : {}), ...(signal ? { signal } : {}) });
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
    const flags = parseFlags(rest, ['--entry-dir', '--config']);
    return listNativeEntryJobs({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      ...(flags.has('--config') ? { configPath: flags.get('--config') } : {})
    });
  }
  if (sub === 'job') {
    const [jobId, ...flagArgs] = rest;
    if (!jobId || jobId.startsWith('--')) fail('NATIVE_ENTRY_OPTIONS_REFUSED');
    const flags = parseFlags(flagArgs, ['--entry-dir', '--config', '--log-offset', '--log-bytes']);
    return readNativeEntryJob({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      ...(flags.has('--config') ? { configPath: flags.get('--config') } : {}),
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
