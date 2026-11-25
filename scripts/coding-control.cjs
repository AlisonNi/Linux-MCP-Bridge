'use strict';
// Owner-only Unix control channel. Never signals a PID from a file or resets a tunnel.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const crypto = require('node:crypto');
const { readProcess } = require('./funnel-trial-check.cjs');
const { prepareStateParent, trustedDirectory } = require('./coding-trial.cjs');
const DEFAULT_STATE = path.join(os.homedir(), '.local/state/localbridge-linux/coding-trials');
const fail = code => { throw new Error(code); };
const within = (a, b) => b.startsWith(a + path.sep);
async function readRegistration(stateParent) {
  const file = path.join(stateParent, 'control.json');
  const st = await fs.lstat(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() || st.mode & 0o077 || st.nlink !== 1 ||
      st.size > 8192 || await fs.realpath(file) !== file) fail('CODING_CONTROL_REGISTRATION_UNTRUSTED');
  const bytes = await fs.readFile(file), registration = JSON.parse(bytes);
  if (registration.version !== 1 || !/^[a-f0-9]{64}$/.test(registration.nonce || '') ||
      typeof registration.socket !== 'string' || !within(stateParent, registration.socket) ||
      path.basename(registration.socket) !== 'control.sock' || path.dirname(path.dirname(registration.socket)) !== stateParent ||
      !/^control-[a-zA-Z0-9]+$/.test(path.basename(path.dirname(registration.socket)))) fail('CODING_CONTROL_REGISTRATION_UNTRUSTED');
  await trustedDirectory(path.dirname(registration.socket), true);
  const socket = await fs.lstat(registration.socket);
  if (!socket.isSocket() || socket.uid !== process.getuid() || socket.mode & 0o077) fail('CODING_CONTROL_SOCKET_UNTRUSTED');
  const owner = registration.owner;
  if (!Number.isInteger(owner?.pid) || owner.pid < 1 || !/^[a-f0-9-]{36}$/.test(owner.bootId || '') ||
      !/^\d+$/.test(owner.startTicks || '') || typeof owner.executable !== 'string') fail('CODING_CONTROL_OWNER_UNVERIFIED');
  const current = await readProcess(owner.pid).catch(() => null);
  if (!current || current.uid !== process.getuid() || !owner || owner.bootId !== current.bootId ||
      owner.startTicks !== current.startTicks || owner.executable !== current.executable)
    fail('CODING_CONTROL_OWNER_UNVERIFIED');
  return { file, st, bytes, registration };
}

async function createCodingControl({ stateParent = DEFAULT_STATE, onStop, describe = () => ({ state: 'preparing' }) } = {}) {
  await prepareStateParent(stateParent);
  const file = path.join(stateParent, 'control.json'), owner = await readProcess(process.pid);
  const nonce = crypto.randomBytes(32).toString('hex');
  // Exclusive registration prevents two independently managed coding windows.
  const handle = await fs.open(file, 'wx', 0o600).catch(() => fail('CODING_CONTROL_ALREADY_REGISTERED'));
  const identity = await handle.stat();
  let dir, server, bytes, finalReport, finished = false, retainRegistration = false;
  const clients = new Set();
  const reply = (socket, value) => { if (!socket.destroyed) socket.end(JSON.stringify(value) + '\n'); };
  const close = async () => {
    if (finished) return;
    finished = true;
    const errors = [];
    if (server) await new Promise(resolve => server.close(resolve));
    try {
      const st = await fs.lstat(file);
      if (st.ino !== identity.ino || st.dev !== identity.dev || st.isSymbolicLink() || !st.isFile() ||
          bytes && !(await fs.readFile(file)).equals(bytes)) fail('CODING_CONTROL_REGISTRATION_CHANGED');
      if (!retainRegistration) await fs.unlink(file);
    } catch (e) { errors.push(e); }
    if (dir) {
      try { await trustedDirectory(dir, true); await fs.rmdir(dir); } catch (e) { errors.push(e); }
    }
    if (errors.length) fail('CODING_CONTROL_CLEANUP_UNVERIFIED');
  };
  try {
    // LB_TEMP_RUNTIME_STATE: control.sock and control.json bind this directory to the authorized runtime registration; preserve control- validation (credential-state exception, existing close/finally cleanup).
    dir = await fs.mkdtemp(path.join(stateParent, 'control-'));
    const socketPath = path.join(dir, 'control.sock');
    server = net.createServer(socket => {
      clients.add(socket); let buffer = '', handled = false;
      socket.setTimeout(30000, () => socket.destroy());
      socket.on('error', () => {}); socket.on('close', () => clients.delete(socket));
      socket.on('data', chunk => {
        if (handled) return;
        buffer += chunk.toString('utf8');
        if (Buffer.byteLength(buffer) > 1024) { handled = true; socket.destroy(); return; }
        if (!buffer.includes('\n')) return;
        handled = true;
        try {
          const input = JSON.parse(buffer);
          if (Object.keys(input).sort().join(',') !== 'nonce,operation' || !/^[a-f0-9]{64}$/.test(input.nonce || '') ||
              !crypto.timingSafeEqual(Buffer.from(input.nonce), Buffer.from(nonce)) || !['status', 'stop', 'panic'].includes(input.operation))
            return reply(socket, { error: 'CODING_CONTROL_REQUEST_DENIED' });
          if (input.operation === 'status') return reply(socket, { present: true, ...describe() });
          if (finalReport) return reply(socket, finalReport);
          onStop(input.operation);
          socket.waitingForCleanup = true;
        } catch { reply(socket, { error: 'CODING_CONTROL_REQUEST_DENIED' }); }
      });
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(socketPath, resolve); });
    await fs.chmod(socketPath, 0o600);
    bytes = Buffer.from(JSON.stringify({ version: 1, nonce, socket: socketPath,
      owner: { pid: owner.pid, bootId: owner.bootId, startTicks: owner.startTicks, executable: owner.executable } }) + '\n');
    await handle.writeFile(bytes); await handle.sync(); await handle.close();
    return { async finish(report) {
      if (finished) return { registrationRemoved: !retainRegistration };
      finalReport = { present: true, state: 'closed', cleanupVerified: report.cleanupVerified === true };
      try {
        const st = await fs.lstat(file);
        if (st.ino !== identity.ino || st.dev !== identity.dev || st.isSymbolicLink() || !st.isFile() ||
            !(await fs.readFile(file)).equals(bytes)) finalReport.cleanupVerified = false;
      } catch { finalReport.cleanupVerified = false; }
      // Unknown public cleanup remains a blocking private record for later lb stop/panic.
      retainRegistration = !finalReport.cleanupVerified;
      for (const socket of clients) if (socket.waitingForCleanup) reply(socket, finalReport); else socket.destroy();
      await close();
      return { registrationRemoved: !retainRegistration };
    } };
  } catch (e) {
    await handle.close().catch(() => {});
    for (const socket of clients) socket.destroy();
    await close().catch(() => {}); throw e;
  }
}

async function requestCodingControl(operation, { stateParent = DEFAULT_STATE, timeoutMs = 25000 } = {}) {
  if (!['status', 'stop', 'panic'].includes(operation)) fail('CODING_CONTROL_OPTIONS_INVALID');
  // Absence is a no-op for the ordinary lb lifecycle, including older installations.
  try { await fs.lstat(path.join(stateParent, 'control.json')); }
  catch (e) { if (e.code === 'ENOENT') return { present: false, cleanupVerified: true }; throw e; }
  await trustedDirectory(stateParent, true);
  if (await fs.realpath(stateParent) !== stateParent || !within(path.join(os.homedir(), '.local/state/localbridge-linux'), stateParent))
    fail('CODING_CONTROL_STATE_SCOPE');
  const { registration } = await readRegistration(stateParent);
  return new Promise((resolve, reject) => {
    const socket = net.connect(registration.socket); let buffer = '', settled = false;
    const finish = (error, result) => { if (settled) return; settled = true; clearTimeout(timer); socket.destroy(); error ? reject(error) : resolve(result); };
    const timer = setTimeout(() => finish(new Error('CODING_CONTROL_TIMEOUT')), timeoutMs);
    socket.setTimeout(timeoutMs, () => finish(new Error('CODING_CONTROL_TIMEOUT')));
    socket.once('error', () => finish(new Error('CODING_CONTROL_UNREACHABLE')));
    socket.once('connect', () => socket.write(JSON.stringify({ operation, nonce: registration.nonce }) + '\n'));
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      if (Buffer.byteLength(buffer) > 8192) return finish(new Error('CODING_CONTROL_RESPONSE_UNTRUSTED'));
      if (!buffer.includes('\n')) return;
      try {
        const result = JSON.parse(buffer);
        if (result.present !== true || operation !== 'status' && (result.state !== 'closed' || typeof result.cleanupVerified !== 'boolean'))
          fail('CODING_CONTROL_RESPONSE_UNTRUSTED');
        finish(null, result);
      } catch { finish(new Error('CODING_CONTROL_RESPONSE_UNTRUSTED')); }
    });
    socket.once('end', () => { if (!settled) finish(new Error('CODING_CONTROL_RESPONSE_INCOMPLETE')); });
  });
}
async function codingUrl({ stateParent = DEFAULT_STATE } = {}) {
  const status = await requestCodingControl('status', { stateParent });
  const file = status.credentialFile;
  if (!status.present || status.state !== 'external-ready' || typeof file !== 'string' ||
      path.basename(file) !== 'connection.json' || path.dirname(path.dirname(file)) !== stateParent ||
      !/^window-[a-zA-Z0-9]+$/.test(path.basename(path.dirname(file)))) fail('CODING_CONTROL_URL_NOT_READY');
  await trustedDirectory(path.dirname(file), true);
  const st = await fs.lstat(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() || st.mode & 0o077 || st.nlink !== 1 ||
      st.size > 4096 || await fs.realpath(file) !== file) fail('CODING_CONTROL_URL_UNTRUSTED');
  const offer = JSON.parse(await fs.readFile(file, 'utf8')), url = new URL(offer.mcpUrl);
  if (url.origin !== status.origin || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !/^\/mcp\/[a-f0-9]{64}$/.test(url.pathname) || offer.until !== status.until || Date.parse(offer.until) <= Date.now())
    fail('CODING_CONTROL_URL_UNTRUSTED');
  return url.toString();
}
if (require.main === module) (async () => {
  const args = process.argv.slice(2);
  if (![1, 3].includes(args.length) || !['--status', '--stop', '--panic', '--url'].includes(args[0]) || args.length === 3 && args[1] !== '--state')
    fail('CODING_CONTROL_OPTIONS_INVALID');
  if (args[0] === '--url') { console.log(await codingUrl({ stateParent: args[2] || DEFAULT_STATE })); return; }
  const operation = args[0].slice(2), result = await requestCodingControl(operation, { stateParent: args[2] || DEFAULT_STATE });
  if (result.present) console.log('coding window: ' + (operation === 'status' ? result.state : result.cleanupVerified ? 'closed; cleanup verified' : 'closed; cleanup UNVERIFIED'));
  if (result.present && operation === 'status') {
    if (typeof result.root === 'string') console.log('coding root: ' + JSON.stringify(result.root));
    if (typeof result.until === 'string') console.log('coding until: ' + JSON.stringify(result.until));
  }
  if (!result.present) console.log('coding window: inactive (no registered window)');
  if (operation !== 'status' && !result.cleanupVerified) process.exitCode = 1;
})().catch(error => {
  const code = String(error.message || '').split(':', 1)[0];
  const safeCode = /^CODING_(?:CONTROL|PATH)_[A-Z_]+$/.test(code) ? code : 'CODING_CONTROL_UNVERIFIED';
  console.error('WARN: ' + safeCode + ': coding window control/cleanup is unverified; no historical PID was signalled.');
  process.exitCode = 1;
});
module.exports = { createCodingControl, requestCodingControl, codingUrl, DEFAULT_STATE };
