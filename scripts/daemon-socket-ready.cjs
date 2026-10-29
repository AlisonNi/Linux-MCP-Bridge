'use strict';
// ExecStartPost helper for the dedicated user unit. Only waits for and restricts its own socket.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { performance } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');
const { loadConfig } = require('../src/config.cjs');
const { readProcess, matchesDaemon } = require('./funnel-trial-check.cjs');
const { UNIT, privateSnapshot, parseOwner, inspectUnit, processInGroup, ownsSocket } = require('./daemon-owner-check.cjs');
const fail = code => { throw new Error(code); };
const inside = (root, file) => file === root || file.startsWith(root + path.sep);
async function prepareSocket({ pid, socketPath, daemon, workspaceConfig = process.env.LOCALBRIDGE_CONFIG_PATH,
  inspectProcess = readProcess, unitQuery = inspectUnit, inGroup = processInGroup, socketOwner = ownsSocket,
  timeoutMs = 10000, pollMs = 200 } = {}) {
  const report = { ready: false, changesApplied: false, authorizationGranted: false };
  try {
    if (!Number.isSafeInteger(pid) || pid < 1 || ![socketPath, daemon].every(p => typeof p === 'string' &&
        path.isAbsolute(p) && !/[\x00-\x1f\x7f]/.test(p)) || !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000 ||
        !Number.isInteger(pollMs) || pollMs < 1 || pollMs > 1000) fail('SOCKET_OPTIONS_INVALID');
    const dir = path.dirname(socketPath), protectedRoot = path.join(os.homedir(), '.local/state/localbridge-linux');
    const workspaces = await loadConfig(workspaceConfig), parent = await fs.lstat(dir), binary = await fs.lstat(daemon);
    if (!inside(protectedRoot, dir) || await fs.realpath(dir) !== dir || !parent.isDirectory() || parent.isSymbolicLink() ||
        parent.uid !== process.getuid() || (parent.mode & 0o077) ||
        workspaces.some(w => inside(w.root, dir) || inside(dir, w.root))) fail('SOCKET_PRIVATE_SCOPE_INVALID');
    if (!binary.isFile() || binary.isSymbolicLink() || binary.uid !== process.getuid() || (binary.mode & 0o077) ||
        !(binary.mode & 0o100) || await fs.realpath(daemon) !== daemon) fail('SOCKET_DAEMON_UNVERIFIED');
    const previous = parseOwner((await privateSnapshot(path.join(dir, 'daemon-owner.json'))).bytes);
    if (previous.executable !== daemon) fail('SOCKET_DAEMON_UNVERIFIED');
    const current = await inspectProcess(pid), owner = { pid, bootId: current.bootId, startTicks: current.startTicks, executable: daemon };
    const unit = await unitQuery(), expected = { daemon, dir, socketPath };
    const verify = async () => {
      const now = await inspectProcess(pid), u = await unitQuery();
      if (!matchesDaemon(owner, now, expected) || !['activating', 'active'].includes(u.ActiveState) ||
          !['start-post', 'running'].includes(u.SubState) || u.MainPID !== String(pid) ||
          !/^[a-f0-9]{32}$/.test(u.InvocationID || '') || u.InvocationID !== unit.InvocationID ||
          typeof u.ControlGroup !== 'string' || !u.ControlGroup.startsWith('/') ||
          !u.ControlGroup.endsWith('/' + UNIT) || u.ControlGroup !== unit.ControlGroup || !await inGroup(pid, u.ControlGroup))
        fail('SOCKET_MANAGED_PROCESS_UNVERIFIED');
    };
    await verify();
    const end = performance.now() + timeoutMs;
    let socket;
    while (performance.now() < end) {
      // A previous run can leave the pathname behind. Existence (or even a new
      // inode) is not readiness: only accept the current managed PID's listener.
      socket = undefined;
      try { socket = await fs.lstat(socketPath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (socket) {
        if (!socket.isSocket() || socket.isSymbolicLink() || socket.uid !== process.getuid()) fail('SOCKET_HOLDER_UNVERIFIED');
        try {
          if (await fs.realpath(socketPath) !== socketPath) fail('SOCKET_HOLDER_UNVERIFIED');
          if (await socketOwner(pid, socketPath)) break;
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      socket = undefined;
      await delay(Math.min(pollMs, Math.max(1, end - performance.now()))); await verify();
    }
    if (!socket) {
      // Preserve the foreign-holder error for registered sockets, including
      // non-listeners. No registry entry means a stale/missing socket timed out.
      // An unreadable registry is indeterminate and fails closed in the catch.
      const rows = (await fs.readFile('/proc/net/unix', 'utf8')).trim().split('\n').slice(1);
      if (rows.some(row => row.trim().split(/\s+/).slice(7).join(' ') === socketPath)) fail('SOCKET_HOLDER_UNVERIFIED');
      fail('SOCKET_NOT_READY');
    }
    if (!socket.isSocket() || socket.isSymbolicLink() || socket.uid !== process.getuid() ||
        await fs.realpath(socketPath) !== socketPath || !await socketOwner(pid, socketPath)) fail('SOCKET_HOLDER_UNVERIFIED');
    await verify();
    const sameSocket = async () => {
      const st = await fs.lstat(socketPath);
      if (!st.isSocket() || st.isSymbolicLink() || st.uid !== process.getuid() || st.ino !== socket.ino || st.dev !== socket.dev)
        fail('SOCKET_PATH_CHANGED');
      return st;
    };
    await sameSocket();
    if ((socket.mode & 0o777) !== 0o600) { await fs.chmod(socketPath, 0o600); report.changesApplied = true; }
    const after = await sameSocket();
    if ((after.mode & 0o777) !== 0o600 || !await socketOwner(pid, socketPath)) fail('SOCKET_PERMISSION_UNVERIFIED');
    await verify(); report.ready = true; report.code = 'SOCKET_PRIVATE_READY';
  } catch (error) {
    report.code = /^(SOCKET|OWNER)_[A-Z_]+$/.test(error.message || '') ? error.message : 'SOCKET_REVIEW_UNAVAILABLE';
  }
  return report;
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Dedicated unit ExecStartPost only: --pid MAINPID --socket ABSOLUTE --daemon ABSOLUTE');
    console.log('Waits up to 10 seconds for the verified daemon socket; restricts it to 600. Never starts/stops a process or opens public access.');
  } else (async () => {
    const args = process.argv.slice(2), values = {};
    if (args.length !== 6) fail('SOCKET_OPTIONS_INVALID');
    for (let i = 0; i < args.length; i += 2) {
      if (!['--pid', '--socket', '--daemon'].includes(args[i]) || Object.hasOwn(values, args[i])) fail('SOCKET_OPTIONS_INVALID');
      values[args[i]] = args[i + 1];
    }
    if (!/^[1-9]\d*$/.test(values['--pid'] || '')) fail('SOCKET_OPTIONS_INVALID');
    return prepareSocket({ pid: Number(values['--pid']), socketPath: values['--socket'], daemon: values['--daemon'] });
  })().then(report => { console.log(JSON.stringify(report)); if (!report.ready) process.exitCode = 1; })
    .catch(() => { console.error('SOCKET_OPTIONS_REFUSED: use --help; no service or network changes applied.'); process.exitCode = 2; });
}
module.exports = { prepareSocket };
