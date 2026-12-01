'use strict';
// Actual fixed native entry and kernel READY packet; manager/cgroups are substitutes.
const fs = require('node:fs/promises'), path = require('node:path');
const { spawn } = require('node:child_process');
const { startupFixture } = require('./worker-native-startup-fixture.cjs');
const { buildReadyTransport } = require('../../src/ready-transport.cjs');
const { createNativeProduct } = require('../../src/worker-native-product.cjs');
async function nativeProductFixture(t, { duration = 45000, stopDelay = 120, startupAbortAdapter = false, deferRegistry = false, observationRun = false } = {}) {
  const f = await startupFixture(t, 'unified-v2', duration, { nativeProduct: true, startupAbortAdapter, deferRegistry, observationRun });
  const transportBase = deferRegistry ? path.dirname(f.directory) : f.directory;
  f.transportDirectory = observationRun ? path.join(path.dirname(f.directory), 'transport') : path.join(transportBase, 'notify');
  await fs.mkdir(f.transportDirectory, { mode: 0o700 });
  await buildReadyTransport({ directory: f.transportDirectory });
  f.notifySocket = path.join(transportBase, 'ready.sock');
  const receiver = spawn('/usr/bin/python3', ['-u', path.join(__dirname, 'ready-receiver.py'), f.notifySocket, 'native'], { stdio: ['ignore', 'pipe', 'pipe'] });
  f.receiver = receiver;
  f.received = new Promise((resolve, reject) => {
    let pending = '', listening = false;
    receiver.stdout.on('data', b => {
      pending += b; let i;
      while ((i = pending.indexOf('\n')) >= 0) {
        const message = JSON.parse(pending.slice(0, i)); pending = pending.slice(i + 1);
        if (message.listening) { listening = true; f.receiverReady?.(); }
        else {
          f.packet = message;
          if (!f.suppressReady && message.message === 'READY=1' && message.credentials?.[0]?.[0] === f.children.guard?.child.pid) {
            f.props.guard.ActiveState = 'active'; f.props.guard.SubState = 'running';
            f.props.guard.ActiveEnterTimestampMonotonic = (process.hrtime.bigint() / 1000n).toString();
          }
          resolve(message);
        }
      }
    });
    receiver.once('exit', code => { if (!f.packet && code !== 0) reject(new Error(listening ? 'READY_RECEIVE_FAILED' : 'READY_LISTEN_FAILED')); });
  }); f.received.catch(() => {});
  await new Promise(resolve => { f.receiverReady = resolve; });
  t.after(() => { if (receiver.exitCode === null) receiver.kill('SIGTERM'); });
  f.stopCalls = []; f.residual = false; f.loseStopAck = false;
  const descendants = new Set();
  async function exists(pid) {
    try { const value = await fs.readFile('/proc/' + pid + '/stat', 'utf8'); return !['Z', 'X'].includes(value.slice(value.lastIndexOf(')') + 2).split(' ')[0]); }
    catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
  }
  async function collect(pid) {
    try { const text = await fs.readFile('/proc/' + pid + '/task/' + pid + '/children', 'utf8');
      for (const token of text.trim().split(/\s+/).filter(Boolean)) { const n = Number(token); descendants.add(n); await collect(n); }
    } catch (e) { if (e.code !== 'ENOENT' && e.code !== 'ESRCH') throw e; }
  }
  f.refreshNative = async role => {
    if (role === 'controller') await collect(f.children.controller.child.pid);
    if (!await exists(f.children[role].child.pid)) {
      f.props[role].MainPID = '0'; f.props[role].ActiveState = 'inactive'; f.props[role].SubState = 'dead';
    }
  };
  f.nativeRead = async file => {
    for (const [role, c] of Object.entries(f.children)) {
      if (f.props[role] && file === '/sys/fs/cgroup' + f.props[role].ControlGroup + '/cgroup.procs') {
        if (f.startupStopped.has(role))
          return f.startupResidual.has(role) ? String(c.child.pid) + '\n' : '';
        const list = [];
        if (await exists(c.child.pid)) list.push(c.child.pid);
        if (role === 'controller') { await collect(c.child.pid); for (const pid of descendants) if (await exists(pid)) list.push(pid); }
        if (f.residual && role === 'controller' && !list.length) list.push(process.pid);
        return list.join('\n') + (list.length ? '\n' : '');
      }
    }
  };
  f.nativeCommand = async (exe, args) => {
    if (exe !== '/usr/bin/systemctl' || args.length !== 4 || args.slice(0, 3).join(' ') !== '--user --no-block stop') throw new Error('FIXTURE_ACTION_REFUSED');
    const entry = (await f.registry.inspect()).entries.find(e => e.unit === args[3]);
    if (!entry || !['controller', 'worker'].includes(entry.role)) throw new Error('FIXTURE_ACTION_REFUSED');
    f.stopCalls.push(entry.role);
    if (f.stopCalls.filter(r => r === entry.role).length !== 1) throw new Error('DUPLICATE_STOP');
    await f.refreshNative(entry.role);
    setTimeout(() => f.children[entry.role].child.kill('SIGTERM'), stopDelay).unref();
    if (f.loseStopAck) throw new Error('LOST_ACK');
    return { stdout: '', stderr: '' };
  };
  f.product = (extra = {}) => {
    const product = createNativeProduct({ registry: f.registry, driver: f.driver, command: f.command, transportDirectory: f.transportDirectory, registrationPublicationCoordination: true, ...extra });
    return Object.freeze({ ...product, async start() {
      try { return await product.start(); }
      catch (error) {
        // Every native test gets the same fixed diagnostics, including failures
        // before its intended mutation. Preserve the original error and result.
        t.diagnostic?.(JSON.stringify({ startup: { failureStage: error.startup?.failureStage,
          failureCode: error.startup?.failureCode, registrationFailure: error.startup?.registrationFailure },
          refusals: Object.fromEntries(Object.entries(f.children).map(([role, child]) => [role, child.diagnostic()])),
          readFailures: f.readFailures }));
        throw error;
      }
    } });
  };
  return f;
}
module.exports = { nativeProductFixture };
