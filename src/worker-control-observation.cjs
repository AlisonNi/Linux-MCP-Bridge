'use strict';
// Read-only staging evidence; never binds, admits, notifies or invokes a stop.
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { performance } = require('node:perf_hooks');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry } = require('./worker-instances.cjs');
const { isNativeProductDriver, isSystemdInstanceDriver } = require('./worker-systemd.cjs');
const { inspectNativeControlStart } = require('./worker-native-control.cjs');
const fail = suffix => { const code = 'WORKER_CONTROL_OBSERVATION_' + suffix; throw Object.assign(new Error(code), { code }); };
function readInfo(socketPath, token) {
  return new Promise((resolve, reject) => {
    let timer;
    const req = http.request({ socketPath, method: 'GET', path: '/info', headers: { authorization: 'Bearer ' + token } }, res => {
      if (res.statusCode !== 200) { res.resume(); req.destroy(); return reject(new Error('RESPONSE_REFUSED')); }
      const chunks = []; let bytes = 0;
      res.on('data', b => { bytes += b.length; if (bytes > 4096) req.destroy(new Error('RESPONSE_LIMIT')); else chunks.push(b); });
      res.on('error', reject); res.on('aborted', () => reject(new Error('RESPONSE_ABORTED')));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('RESPONSE_INVALID')); } });
    });
    req.on('error', reject); req.on('close', () => clearTimeout(timer));
    timer = setTimeout(() => req.destroy(new Error('RESPONSE_TIMEOUT')), 1000); req.end();
  });
}
function controlBarrierRequest(socketPath, token, action, input) {
  if (!['prepare-binding', 'finish-binding', 'prepare-registration', 'finish-registration', 'prepare-registration-release', 'finish-registration-release', 'prepare-registration-publication', 'finish-registration-publication'].includes(action)) return Promise.reject(new Error('BARRIER_ACTION_REFUSED'));
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(input); let timer;
    if (Buffer.byteLength(payload) > 2048) return reject(new Error('BARRIER_INPUT_LIMIT'));
    const req = http.request({ socketPath, method: 'POST', path: '/' + action,
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } }, res => {
      if (res.statusCode !== 200) { res.resume(); req.destroy(); return reject(new Error('BARRIER_REFUSED')); }
      const chunks = []; let bytes = 0;
      res.on('data', b => { bytes += b.length; if (bytes > 4096) req.destroy(new Error('BARRIER_RESPONSE_LIMIT')); else chunks.push(b); });
      res.on('error', reject); res.on('aborted', () => reject(new Error('BARRIER_ABORTED')));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('BARRIER_RESPONSE_INVALID')); } });
    });
    req.on('error', reject); req.on('close', () => clearTimeout(timer));
    timer = setTimeout(() => req.destroy(new Error('BARRIER_TIMEOUT')), 1000); req.end(payload);
  });
}
function createControlObservation({ registry, driver, rpcInfo = readInfo } = {}) {
  if (!isInstanceRegistry(registry) || !isSystemdInstanceDriver(driver) || typeof rpcInfo !== 'function') fail('OPTIONS_INVALID');
  let busy = false;
  return Object.freeze({ deploymentReady: false,
    async observe(role) {
      if (!['controller', 'guard'].includes(role)) fail('ROLE_INVALID');
      if (busy) fail('BUSY'); busy = true;
      let stage = 'scope'; const until = performance.now() + 5000;
      const check = () => { if (performance.now() >= until) fail('TIMEOUT'); };
      async function bounded(fn) {
        check(); let timer;
        try { const value = await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('TIMEOUT')), Math.max(1, Math.min(1000, until - performance.now())));
        })]); check(); return value; } finally { clearTimeout(timer); }
      }
      try {
        const initial = await bounded(() => inspectNativeControlStart(registry, role, { nativeProduct: isNativeProductDriver(driver, registry) }));
        stage = 'discovery'; const first = await bounded(() => driver.discoverControl(role));
        if (first.requestHash !== initial.requestHash || first.generationId !== initial.entry.generationId ||
            first.role !== role || first.phase !== (role === 'guard' ? 'standby' : 'running') || first.phaseVerified !== true ||
            first.bound !== false || first.readinessVerified !== false || first.deploymentReady !== false) fail('DISCOVERY_CHANGED');
        stage = 'rpc'; const socketPath = path.join(registry.directory, role + '-control.sock');
        async function socket() {
          const s = await fs.lstat(socketPath);
          if (!s.isSocket() || s.uid !== process.getuid() || (s.mode & 0o777) !== 0o600 || s.nlink !== 1) fail('SOCKET_INVALID');
          return { dev: String(s.dev), ino: String(s.ino) };
        }
        const socketIdentity = await socket();
        const info = await bounded(() => rpcInfo(socketPath, initial.workspace.token));
        if (info?.version !== 1 || info.role !== role || info.generationId !== initial.entry.generationId ||
            info.launchId !== initial.owner.launchId || info.requestHash !== initial.requestHash ||
            !same(info.processIdentity, first.observed.processIdentity) || info.workerRuntimeInstanceId !== registry.context.workerRuntimeInstanceId ||
            info.deadline !== registry.context.deadline || info.admissionClosed !== true || info.readyNotificationSent !== false ||
            info.deploymentReady !== false || !same(await socket(), socketIdentity)) fail('RPC_IDENTITY_UNVERIFIED');
        stage = 'final-check'; const second = await bounded(() => driver.discoverControl(role));
        if (!same(first, second) || !same(initial, await bounded(() => inspectNativeControlStart(registry, role, { nativeProduct: isNativeProductDriver(driver, registry) }))) ||
            !same(await socket(), socketIdentity)) fail('SNAPSHOT_CHANGED');
        check(); return Object.freeze({ version: 1, status: 'verified', snapshotOnly: true, identityVerified: true, phaseVerified: true,
          role, phase: first.phase, generationId: first.generationId, requestHash: first.requestHash,
          observed: first.observed, deadline: registry.context.deadline, bound: false, readinessVerified: false,
          readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false });
      } catch {
        return Object.freeze({ version: 1, status: 'unverified', snapshotOnly: true, role, failureStage: stage,
          identityVerified: false, phaseVerified: false, bound: false, readinessVerified: false,
          readyNotificationSent: false, controllerAdmitted: false, deploymentReady: false });
      } finally { busy = false; }
    }
  });
}
module.exports = { createControlObservation, readControlInfo: readInfo, controlBarrierRequest };
