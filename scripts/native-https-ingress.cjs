#!/usr/bin/env node
'use strict';
// Local CLI for isolated Native HTTPS ingress over Tailscale Serve or Funnel.
const os = require('node:os');
const path = require('node:path');
const { defaultConfigPath } = require('../src/config.cjs');
const {
  NATIVE_HTTPS_INGRESS_ACK,
  startIsolatedNativeHttpsIngress,
  inspectIsolatedNativeHttpsIngress,
  stopIsolatedNativeHttpsIngress
} = require('../src/native-https-ingress.cjs');

const fail = code => { throw Object.assign(new Error(code), { code }); };
const USAGE = [
  'Usage:',
  '  scripts/lb native-https-ingress --workspace <id> --ack ' + NATIVE_HTTPS_INGRESS_ACK +
    ' [--transport serve|funnel] [--config <abs-file>] [--entry-dir <abs-dir>] [--https-port <443|8443|10000>]' +
    ' [--allow-port-443] [--archive-mode] [--local-port <1..65535>] [--tailscale <abs-bin>]' +
    ' [--socket <abs-sock>] [--max-duration-ms <1000..1800000>]',
  '  scripts/lb native-https-status [--entry-dir <abs-dir>]',
  '  scripts/lb native-https-stop [--entry-dir <abs-dir>] [--wait-ms <ms>]'
].join('\n');

function defaultEntryDir() {
  const base = process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  return path.join(base, 'localbridge-linux', 'native-entry');
}

function parseFlags(args, allowed, booleanFlags = []) {
  const out = new Map();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (booleanFlags.includes(flag)) {
      if (out.has(flag)) fail('NATIVE_HTTPS_INGRESS_OPTIONS_REFUSED');
      out.set(flag, true);
      continue;
    }
    if (!allowed.includes(flag) || out.has(flag) || i + 1 >= args.length) fail('NATIVE_HTTPS_INGRESS_OPTIONS_REFUSED');
    const val = args[++i];
    if (!val || val.startsWith('--')) fail('NATIVE_HTTPS_INGRESS_OPTIONS_REFUSED');
    out.set(flag, val);
  }
  return out;
}

function intFlag(map, name, fallback) {
  if (!map.has(name)) return fallback;
  const raw = map.get(name);
  if (!/^\d+$/.test(raw)) fail('NATIVE_HTTPS_INGRESS_OPTIONS_REFUSED');
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) fail('NATIVE_HTTPS_INGRESS_OPTIONS_REFUSED');
  return n;
}

async function main() {
  const [sub, ...rest] = process.argv.slice(2);
  if (!sub || sub === '--help' || sub === '-h' || (rest.length === 1 && ['--help', '-h'].includes(rest[0]))) {
    process.stdout.write(USAGE + '\n');
    return;
  }
  if (sub === 'status') {
    const flags = parseFlags(rest, ['--entry-dir']);
    const result = await inspectIsolatedNativeHttpsIngress({ entryDir: flags.get('--entry-dir') || defaultEntryDir() });
    process.stdout.write(JSON.stringify(result) + '\n');
    return;
  }
  if (sub === 'stop') {
    const flags = parseFlags(rest, ['--entry-dir', '--wait-ms']);
    const result = await stopIsolatedNativeHttpsIngress({
      entryDir: flags.get('--entry-dir') || defaultEntryDir(),
      waitMs: intFlag(flags, '--wait-ms', 10000)
    });
    process.stdout.write(JSON.stringify(result) + '\n');
    if (result.state !== 'stopped' || result.routeRevoked !== true) process.exitCode = 78;
    return;
  }
  if (sub === 'start') {
    const flags = parseFlags(rest, [
      '--workspace', '--ack', '--config', '--entry-dir', '--https-port', '--local-port',
      '--tailscale', '--socket', '--max-duration-ms', '--transport'
    ], ['--allow-port-443', '--archive-mode']);
    const controller = new AbortController();
    const terminate = () => controller.abort('SIGTERM');
    const interrupt = () => controller.abort('SIGINT');
    process.on('SIGTERM', terminate);
    process.on('SIGINT', interrupt);
    try {
      const handle = await startIsolatedNativeHttpsIngress({
        entryDir: flags.get('--entry-dir') || defaultEntryDir(),
        configPath: flags.get('--config') || process.env.LOCALBRIDGE_CONFIG_PATH || defaultConfigPath(),
        workspaceId: flags.get('--workspace'),
        ack: flags.get('--ack'),
        transport: flags.get('--transport'),
        httpsPort: intFlag(flags, '--https-port', undefined),
        allowStandardPort443: flags.get('--allow-port-443') === true,
        archiveMode: flags.get('--archive-mode') === true,
        localPort: intFlag(flags, '--local-port', undefined),
        executable: flags.get('--tailscale') || process.env.LB_TAILSCALE,
        socketPath: flags.get('--socket') || process.env.LB_TAILSCALE_SOCKET,
        maxDurationMs: intFlag(flags, '--max-duration-ms', 30 * 60 * 1000)
      }, {
        signal: controller.signal,
        onReady: state => process.stdout.write(JSON.stringify(state) + '\n')
      });
      const closed = await handle.waitUntilStopped();
      process.stdout.write(JSON.stringify(closed) + '\n');
      if (closed.state === 'cleanup-warning') process.exitCode = 78;
    } finally {
      process.off('SIGTERM', terminate);
      process.off('SIGINT', interrupt);
    }
    return;
  }
  fail('NATIVE_HTTPS_INGRESS_OPTIONS_REFUSED');
}

if (require.main === module) {
  main().catch(err => {
    process.stderr.write(JSON.stringify({ ok: false, code: err.code || err.message, details: err.details || null }) + '\n');
    process.exitCode = 1;
  });
}
