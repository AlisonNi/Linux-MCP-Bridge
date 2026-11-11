'use strict';
// Fixed child entry. Its private parent capability is never an argv or environment value.
const path = require('node:path');
const { z } = require('zod');
const { openNativeWorkerState } = require('./worker-submission.cjs');
const { startWorkerMcp } = require('./worker-mcp.cjs');
const { OFFER, readPrivate, offerSchema, secretHash, createProductScope, key } = require('./worker-product-scope.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const { probeProductMcp } = require('./worker-product-wire.cjs');
async function childMain(directory) {
  let instance, secret, ending = false, started = false, timer, poll;
  const send = value => { if (process.connected) process.send(value, () => {}); };
  async function finish(kind, operationId) {
    if (ending) return; ending = true; clearInterval(timer);
    try {
      // WPC-01 §5.1: `detached` is the service-side quiesce/detach IPC receipt,
      // one step of closeChild('handoff'). It is NOT proof that the owner-side
      // MCP child replacement succeeded; the owner re-verifies scope, port and
      // child identity before reporting `open`.
      const result = instance ? await (kind === 'handoff' ? instance.maintenanceHandoff() : instance.stop()) : { verified: true };
      send({ type: 'finished', operationId, verified: result.verified === true, detached: result.detached === true });
      process.exitCode = 0;
    } catch { send({ type: 'failed', operationId }); process.exitCode = 1; }
    finally { if (process.connected) process.disconnect(); }
  }
  process.once('disconnect', () => { if (!ending) void finish('stop'); });
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { void finish('stop'); });
  process.on('message', async message => {
    if (message?.type !== 'start') {
      if (!secret || message?.secret !== secret || !z.string().uuid().safeParse(message.operationId).success || !['handoff', 'stop'].includes(message.type)) return;
      void finish(message.type, message.operationId); return;
    }
    if (started || ending) return; started = true;
    let failureStep = 'child-scope';
    try {
      if (!/^[a-f0-9]{64}$/.test(message.secret || '') || !z.string().uuid().safeParse(message.operationId).success ||
          !Number.isInteger(message.port) || message.port < 0 || message.port > 65535) throw new Error('DENIED');
      const registry = await openNativeWorkerState(directory), offer = offerSchema.parse(await readPrivate(directory, OFFER));
      if (secretHash(message.secret) !== offer.childSecretHash) throw new Error('DENIED'); secret = message.secret;
      const check = createProductScope(registry, offer, 'child'), config = await check();
      failureStep = 'child-start';
      instance = await startWorkerMcp({ configPath: path.join(directory, 'prototype.json'), socketPath: path.join(directory, 'worker.sock'),
        expectedRuntimeInstanceId: registry.context.workerRuntimeInstanceId, until: offer.deadline, port: message.port });
      if (ending) { await instance.stop(); return; }
      failureStep = 'child-verify';
      await check(); const info = await probeProductMcp(instance.port, config.workspace, offer.deadline, registry.context.workerRuntimeInstanceId);
      send({ type: 'ready', operationId: message.operationId, ...info, processIdentity: key(await processIdentity()) });
      timer = setInterval(() => {
        if (ending || poll) return;
        poll = check().catch(() => finish('stop')).finally(() => { poll = null; });
      }, 150); timer.unref();
      instance.completion.then(() => { if (!ending) void finish('stop'); }, () => { if (!ending) void finish('stop'); });
    } catch { send({ type: 'failed', operationId: message.operationId, failureStep }); await finish('stop', message.operationId); }
  });
  send({ type: 'listening' });
}
if (require.main === module) {
  if (!process.send || process.argv.length !== 3 || !path.isAbsolute(process.argv[2])) process.exitCode = 2;
  else childMain(process.argv[2]).catch(() => { process.exitCode = 1; });
}
module.exports = { childMain };
