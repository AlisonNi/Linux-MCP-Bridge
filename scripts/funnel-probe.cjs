'use strict';
// Local-only fixed-content probe. No filesystem serving, access logs, MCP, or Funnel commands.
const http = require('node:http');
const { randomUUID } = require('node:crypto');
async function startProbe({ port = 18793, ttlMs = 300000 } = {}) {
  if (!Number.isInteger(port) || (port !== 0 && port !== 18793) || !Number.isInteger(ttlMs) || ttlMs < 1 || ttlMs > 600000)
    throw new Error('PROBE_OPTIONS_INVALID');
  const probeId = randomUUID(), body = 'LocalBridge safe Funnel probe\n' + probeId + '\n';
  const server = http.createServer({ maxHeaderSize: 8192 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Connection: 'close' }); res.end('Method not allowed\n'); return; }
    if (!['/', '/healthz'].includes(req.url)) { res.writeHead(404); res.end('Not found\n'); return; }
    res.writeHead(200, { 'Content-Length': Buffer.byteLength(body) }); res.end(req.method === 'HEAD' ? undefined : body);
  });
  server.requestTimeout = 3000; server.headersTimeout = 3000; server.keepAliveTimeout = 1000;
  server.maxHeadersCount = 32;
  // Suppress Node's default malformed-request diagnostics; never reflect request text.
  server.on('clientError', (_error, socket) => socket.destroy());
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  let closing, timer;
  const closed = new Promise(resolve => server.once('close', resolve));
  const close = () => closing ||= new Promise(resolve => {
    clearTimeout(timer); server.close(resolve); server.closeAllConnections();
  });
  timer = setTimeout(() => void close(), ttlMs); timer.unref();
  return { port: server.address().port, probeId, close, closed };
}
if (require.main === module) startProbe().then(probe => {
  console.log(JSON.stringify({ probe: 'local-only', port: probe.port, probeId: probe.probeId, expiresInSeconds: 300,
    publicRouteCreated: false }));
  process.once('SIGINT', () => void probe.close()); process.once('SIGTERM', () => void probe.close());
}).catch(() => { console.error('PROBE_START_FAILED: no public route was created; check the dedicated local port'); process.exitCode = 1; });
module.exports = { startProbe };
