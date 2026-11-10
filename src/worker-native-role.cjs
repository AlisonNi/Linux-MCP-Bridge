'use strict';
// Fixed explicit native-product entry. No ordinary/lab entry selects this file.
const fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http');
const { isDeepStrictEqual: same } = require('node:util');
const { startNativeControl } = require('./worker-native-control.cjs');
const { openNativeWorkerState } = require('./worker-submission.cjs');
const { startTerminalRole } = require('./worker-terminal.cjs');
const { startLocalProductController } = require('./worker-product-controller.cjs');
const { readNativeProduct } = require('./worker-native-product-scope.cjs');
const { loadReadyTransport } = require('./ready-transport.cjs');
const { hash, secretHash, readPrivate, live } = require('./worker-product-scope.cjs');
const { socketIdentity } = require('./worker-product-wire.cjs');
const fail = () => { throw new Error('WORKER_NATIVE_ROLE_UNVERIFIED'); };
async function startNativeProductRole(role, directory) {
  if (!['controller', 'guard'].includes(role)) fail();
  const registry = await openNativeWorkerState(directory), manifest = await readNativeProduct(registry);
  const owner = await registry.read('launch-owner.json');
  // Capture only in this explicit entry. Loading does not send a notification.
  const transport = role === 'guard' ? await loadReadyTransport({ directory: manifest.transportDirectory, socketPath: process.env.NOTIFY_SOCKET }) : null;
  const file = path.join(directory, 'native-product-' + role + '.sock');
  if (Buffer.byteLength(file) > 100) fail();
  try { await fs.lstat(file); fail(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let control, terminal, product, server, socket, record, stopping, timer, checking;
  async function stop() {
    return stopping ||= (async () => {
      clearInterval(timer); let refused = false;
      for (const instance of [product, terminal, control]) { try { await instance?.stop(); } catch { refused = true; } }
      if (server?.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
      if (socket) { try { if (same(await socketIdentity(file), socket)) await fs.unlink(file); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
      if (refused) fail();
    })();
  }
  const exit = () => { void stop().then(() => { if (require.main === module) process.exit(0); }, () => { if (require.main === module) process.exit(1); }); };
  try {
    control = await startNativeControl(role, directory, { nativeProduct: true });
    server = http.createServer(async (req, res) => {
      let timeout; const reply = (status, value) => { if (!res.destroyed) { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)); } };
      try {
        timeout = setTimeout(() => { req.destroy(); res.destroy(); }, 1000);
        if (req.method !== 'POST' || req.url !== '/product' || stopping || !same(await readNativeProduct(registry), manifest)) fail();
        await live(owner.owner);
        const bearer = req.headers.authorization;
        if (typeof bearer !== 'string' || !/^Bearer [a-f0-9]{64}$/.test(bearer) || secretHash(bearer.slice(7)) !== manifest.capabilityHash) fail();
        let length = 0, chunks = [];
        for await (const b of req) { length += b.length; if (length > 4096) fail(); chunks.push(b); }
        const q = JSON.parse(Buffer.concat(chunks).toString());
        if (!q || Object.keys(q).sort().join(',') !== 'executionId,kind,version' || q.version !== 1 ||
            !['prepare', 'status'].includes(q.kind) || !/^[a-f0-9-]{36}$/.test(q.executionId)) fail();
        if (record && record.executionId !== q.executionId) fail();
        if (q.kind === 'prepare') {
          if (record || Date.now() >= Date.parse(registry.context.deadline)) fail();
          const offer = await readPrivate(directory, 'terminal-offer-v1.json');
          if (offer.executionId !== q.executionId) fail();
          const prepareUntil = Math.min(Date.now() + 10000, Date.parse(registry.context.deadline));
          const prepareAbort = new AbortController();
          const prepareTimer = setTimeout(() => {
            prepareAbort.abort();
            if (record?.status === 'pending') { record = { ...record, status: 'unverified' }; void stop().catch(() => {}); }
          }, Math.max(1, prepareUntil - Date.now()));
          prepareTimer.unref();
          record = { version: 1, role, executionId: q.executionId, manifestHash: hash(manifest), status: 'pending' };
          void (async () => {
            try {
              terminal = await startTerminalRole({ registry, role, relinquish: () => control.stop(), abort: prepareAbort.signal,
                notify: async (message, { signal }) => { if (message !== 'READY=1' || !transport) fail(); await transport.sendReady({ signal }); }, onClosed: exit });
              if (role === 'controller') product = await startLocalProductController({ registry, terminal });
              if (prepareAbort.signal.aborted || Date.now() >= prepareUntil) fail();
              record = { ...record, status: 'prepared' };
            } finally { clearTimeout(prepareTimer); }
          })().catch(() => { record = { ...record, status: 'unverified' }; setImmediate(exit); });
        } else if (!record) fail();
        reply(200, record);
      } catch { reply(403, { error: 'WORKER_NATIVE_ROLE_UNVERIFIED' }); }
      finally { clearTimeout(timeout); }
    });
    server.headersTimeout = 1000; server.requestTimeout = 1000; server.timeout = 1000; server.maxConnections = 4;
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(file, resolve); });
    await fs.chmod(file, 0o600); socket = await socketIdentity(file);
    timer = setInterval(() => {
      if (checking || stopping) return;
      checking = (async () => {
        await live(owner.owner);
        if (!same(await readNativeProduct(registry), manifest) || !same(await socketIdentity(file), socket)) fail();
        if (!record && Date.now() >= Date.parse(registry.context.deadline)) fail();
      })().catch(exit).finally(() => { checking = null; });
    }, 100); timer.unref();
    return Object.freeze({ stop, socketPath: file, nativeProduct: true, deploymentReady: false });
  } catch (error) { await stop().catch(() => {}); throw error; }
}
if (require.main === module) {
  if (process.argv.length !== 4) { console.error('WORKER_NATIVE_ROLE_UNVERIFIED'); process.exitCode = 2; }
  else startNativeProductRole(process.argv[2], process.argv[3]).then(instance => {
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void instance.stop().then(() => process.exit(0), () => process.exit(1)); });
    console.log(JSON.stringify({ nativeProduct: true, admissionClosed: true, deploymentReady: false }));
  }).catch(() => { console.error('WORKER_NATIVE_ROLE_UNVERIFIED'); process.exitCode = 1; });
}
module.exports = { startNativeProductRole };
