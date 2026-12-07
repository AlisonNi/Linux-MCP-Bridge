'use strict';
const { createHmac } = require('node:crypto');
const http = require('node:http'), fs = require('node:fs/promises');
const { outputSchema } = require('./tool-schemas.cjs');
const fail = () => { throw new Error('WORKER_PRODUCT_UNVERIFIED'); };
async function socketIdentity(file) {
  const s = await fs.lstat(file);
  if (!s.isSocket() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o600 || s.nlink !== 1) fail();
  return { dev: String(s.dev), ino: String(s.ino) };
}
async function productRpc(file, secret, input, expected, { signal, beforeSend } = {}) {
  const before = await socketIdentity(file);
  signal?.throwIfAborted();
  if (expected && JSON.stringify(before) !== JSON.stringify(expected)) fail();
  const text = JSON.stringify(input); if (Buffer.byteLength(text) > 4096) fail();
  beforeSend?.();
  const value = await new Promise((resolve, reject) => {
    const request = http.request({ socketPath: file, path: '/product', method: 'POST', agent: false, signal,
      headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } }, response => {
      let data = '', length = 0;
      response.on('data', b => { length += b.length; if (length > 4096) response.destroy(new Error('LIMIT')); else data += b; });
      response.on('error', reject); response.on('aborted', () => reject(new Error('WORKER_PRODUCT_UNVERIFIED')));
      response.on('end', () => { try {
        const value = JSON.parse(data);
        if (response.statusCode !== 200) {
          const error = new Error('WORKER_PRODUCT_UNVERIFIED');
          if (response.statusCode === 403 && value.error === 'WORKER_NATIVE_ROLE_UNVERIFIED')
            error.code = 'WORKER_NATIVE_ROLE_UNVERIFIED';
          if (['request', 'authentication', 'envelope', 'terminal-role', 'scope', 'state'].includes(value.failureStage)) error.productFailureStage = value.failureStage;
          return reject(error);
        }
        resolve(value);
      } catch { reject(new Error('WORKER_PRODUCT_UNVERIFIED')); } });
    });
    const timer = setTimeout(() => request.destroy(new Error('WORKER_PRODUCT_UNVERIFIED')), 1000);
    request.once('close', () => clearTimeout(timer)); request.once('error', reject); request.end(text);
  });
  if (JSON.stringify(await socketIdentity(file)) !== JSON.stringify(before)) fail();
  signal?.throwIfAborted();
  return value;
}
async function probeProductMcp(port, workspace, deadline, workerRuntimeInstanceId, workerGenerationId) {
  const url = 'http://127.0.0.1:' + port + '/mcp/' + workspace.token;
  let sid, id = 0;
  async function request(method, params) {
    const left = Math.min(1000, Date.parse(deadline) - Date.now()); if (left <= 0) fail();
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      ...(sid ? { 'Mcp-Session-Id': sid } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(left) });
    if (response.status !== 200) fail(); sid ||= response.headers.get('mcp-session-id');
    const body = await response.json(); if (!body.result || body.result.isError) fail(); return body.result;
  }
  try {
    await request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'local-product-owner', version: '1' } });
    const connection = (await request('tools/call', { name: 'connection_info', arguments: {} })).structuredContent;
    const info = (await request('tools/call', { name: 'workspace_info', arguments: {} })).structuredContent;
    if (!outputSchema('connection_info').safeParse(connection).success || !outputSchema('workspace_info').safeParse(info).success ||
        connection.commandPersistence !== 'worker-native' || connection.commandBackend?.kind !== 'native-worker-mcp-v1' ||
        connection.commandBackend?.workerRuntimeInstanceId !== workerRuntimeInstanceId ||
        (workerGenerationId && connection.commandBackend?.workerGenerationId !== workerGenerationId) ||
        connection.commandBackend?.explicitMaintenanceHandoff !== true ||
        connection.commandBackend?.handoffSemantics !== 'owner-child-replace' ||
        connection.commandRecovery?.runningJobs?.acrossExplicitMaintenanceHandoff !== true ||
        connection.commandMode !== (workspace.commands ? 'sandbox' : 'disabled') ||
        connection.hostShellAllowed !== false || connection.accessWindow?.expiresAt !== deadline || info.id !== workspace.id ||
        info.root !== workspace.root || info.write !== workspace.write || info.commands !== workspace.commands || info.shell !== false || info.desktop !== false) fail();
    return { runtimeInstanceId: connection.runtimeInstanceId, workerRuntimeInstanceId, port };
  } finally {
    if (sid) await fetch(url, { method: 'DELETE', headers: { 'Mcp-Session-Id': sid }, signal: AbortSignal.timeout(500) }).catch(() => {});
  }
}
function ingressProof(workspace, challenge, workerId, generation, mcpId) {
  return createHmac('sha256', Buffer.from(workspace.token, 'hex'))
    .update(JSON.stringify(['localbridge-native-ingress-v1', challenge, workspace.id,
      require('./public.cjs').workspaceTrustKey(workspace), workerId, generation, mcpId]))
    .digest('hex');
}
module.exports = { ingressProof, productRpc, socketIdentity, probeProductMcp };
