'use strict';
// Dedicated private daemon + foreground CLI only. Never up/down/reset/off or adopt another route.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify, isDeepStrictEqual } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { assertPrivateSocket, summarizeFunnelConfig } = require('./tailscale.cjs');
const execute = promisify(execFile);
const inside = (root, file) => { const r = path.relative(root, file); return !r || (r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r)); };
const empty = config => { const s = summarizeFunnelConfig(config); return s.funnelState === 'none' && !s.configurationPresent; };
const failure = code => new Error(code);

async function funnelOptions({ executable = process.env.LB_TAILSCALE, socketPath = process.env.LB_TAILSCALE_SOCKET,
  workspaceRoots = [] } = {}) {
  if (!executable || !path.isAbsolute(executable) || /[\x00-\x1f\x7f]/.test(executable) || !socketPath)
    throw failure('FUNNEL_CONFIG_REQUIRED');
  await assertPrivateSocket(socketPath).catch(() => { throw failure('FUNNEL_PRIVATE_SOCKET_INVALID'); });
  // This subtree is already hidden from sandbox commands. Do not introduce credentials in an unmasked location.
  const credentials = path.dirname(socketPath), protectedRoot = path.join(os.homedir(), '.local/state/localbridge-linux');
  if (!inside(protectedRoot, credentials) || workspaceRoots.some(root => inside(root, credentials) || inside(credentials, root)))
    throw failure('FUNNEL_CREDENTIAL_SCOPE_INVALID');
  const binary = await fs.realpath(executable).catch(() => { throw failure('FUNNEL_EXECUTABLE_INVALID'); });
  const st = await fs.stat(binary);
  if (!st.isFile() || (st.mode & 0o022) || !(st.mode & 0o111) || ![0, process.getuid()].includes(st.uid))
    throw failure('FUNNEL_EXECUTABLE_INVALID');
  return { executable: binary, socketPath };
}

function ownedRoute(config, host, port, sessionId = null) {
  if (!config || summarizeFunnelConfig(config).funnelState !== 'present' ||
      Object.keys(config).some(k => !['TCP', 'Web', 'AllowFunnel', 'Foreground'].includes(k)) ||
      ['TCP', 'Web', 'AllowFunnel'].some(k => config[k] && Object.keys(config[k]).length)) return null;
  const entries = Object.entries(config.Foreground || {});
  if (entries.length !== 1 || (sessionId && entries[0][0] !== sessionId)) return null;
  const expected = { TCP: { '443': { HTTPS: true } },
    Web: { [host + ':443']: { Handlers: { '/': { Proxy: 'http://127.0.0.1:' + port } } } },
    AllowFunnel: { [host + ':443']: true } };
  return isDeepStrictEqual(entries[0][1], expected) ? entries[0][0] : null;
}
async function processMark(pid) {
  const bootId = (await fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
  const text = await fs.readFile('/proc/' + pid + '/stat', 'utf8');
  const startTicks = text.slice(text.lastIndexOf(')') + 2).split(' ')[19];
  return { pid, bootId, startTicks };
}
async function alive(mark) {
  if (!mark || !Number.isInteger(mark.pid) || mark.pid < 1 || !mark.bootId || !/^\d+$/.test(mark.startTicks || '')) return true;
  try { const now = await processMark(mark.pid); return now.bootId === mark.bootId && now.startTicks === mark.startTicks; }
  catch (e) { return e.code !== 'ENOENT' && e.code !== 'ESRCH'; }
}
async function confirmedAlive(mark) {
  // Unknown identity must block stale takeover, but cannot count as positive restart authorization.
  if (!mark || !Number.isInteger(mark.pid) || mark.pid < 1 || !mark.bootId || !/^\d+$/.test(mark.startTicks || '')) return false;
  try { const now = await processMark(mark.pid); return now.bootId === mark.bootId && now.startTicks === mark.startTicks; }
  catch { return false; }
}

class Funnel {
  constructor(log = () => {}, options = {}) {
    this.options = options; this.log = log; this.run = options.run || execute; this.spawn = options.spawn || spawn;
    this.fetch = options.fetch || globalThis.fetch; this.onChange = options.onChange || (() => {});
    this.queryMs = options.queryTimeoutMs ?? 2000; this.startMs = options.startTimeoutMs ?? 180000;
    this.pollMs = options.pollMs ?? 250; this.healthMs = options.healthIntervalMs ?? 15000;
    this.retryDelays = options.retryDelays || [1000, 2000, 5000, 10000, 30000];
    this.graceMs = options.killGraceMs ?? 1500; this.killMs = options.killWaitMs ?? 500; this.cleanupMs = options.cleanupTimeoutMs ?? 10000;
    this.state = 'stopped'; this.url = null; this.baseUrl = null; this.error = null; this.health = { state: 'unknown' };
    this.cleanup = { state: 'not-started' }; this.child = null; this.desired = false; this.retryCount = 0;
    this.controller = new AbortController(); this.probeController = null; this.sessionId = null;
  }
  status() {
    return { mode: 'funnel', state: this.state, url: this.url, addressChanged: false, protocol: 'https', effectiveProtocol: 'https',
      retryCount: this.retryCount, health: this.health, error: this.error, cleanup: this.cleanup,
      diagnostic: this.error ? { code: this.error, message: 'Funnel needs local inspection.',
        recovery: 'Inspect the explicit private daemon and owned foreground CLI; do not reset shared rules or change workspace permissions.' } : null };
  }
  changed() { try { this.onChange(this.status()); } catch {} }
  async query(args, cleanup = false, timeout = this.queryMs) {
    let timer, aborted;
    const signal = cleanup ? AbortSignal.timeout(timeout) : AbortSignal.any([this.controller.signal, AbortSignal.timeout(timeout)]);
    try {
      const response = await Promise.race([
        this.run(this.executable || this.options.executable, ['--socket=' + (this.socketPath || this.options.socketPath), ...args],
          { timeout, signal, killSignal: 'SIGKILL', maxBuffer: 65536, encoding: 'utf8', windowsHide: true }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(failure('FUNNEL_QUERY_UNAVAILABLE')), timeout); }),
        new Promise((_, reject) => {
          aborted = () => reject(failure('FUNNEL_QUERY_UNAVAILABLE'));
          if (signal.aborted) aborted(); else signal.addEventListener('abort', aborted, { once: true });
        })
      ]);
      return JSON.parse(response.stdout);
    } catch { throw failure('FUNNEL_QUERY_UNAVAILABLE'); }
    finally { clearTimeout(timer); if (aborted) signal.removeEventListener('abort', aborted); }
  }
  async rules(cleanup = false, timeout) { return this.query(['funnel', 'status', '--json'], cleanup, timeout); }
  async prepare({ managedOwner = null } = {}) {
    Object.assign(this, await funnelOptions(this.options));
    const s = await this.query(['status', '--json']);
    if (s?.BackendState !== 'Running' || s.Self?.Online !== true) throw failure('FUNNEL_DAEMON_NOT_READY');
    const host = typeof s.Self.DNSName === 'string' ? s.Self.DNSName.replace(/\.$/, '').toLowerCase() : '';
    if (host.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/.test(host)) throw failure('FUNNEL_DNS_UNVERIFIED');
    if (this.baseUrl && this.baseUrl !== 'https://' + host) throw failure('FUNNEL_IDENTITY_CHANGED');
    const config = await this.rules();
    const managed = managedOwner && Number.isInteger(managedOwner.pid) && managedOwner.pid > 0 &&
      Number.isInteger(managedOwner.port) && managedOwner.port > 0 && managedOwner.port <= 65535;
    if (managedOwner && !managed) throw failure('FUNNEL_RESTART_OWNER_UNVERIFIED');
    if (!empty(config) && !(managed && ownedRoute(config, host, managedOwner.port)))
      throw failure('FUNNEL_EXISTING_OR_UNKNOWN_CONFIG');
    this.lockPath = path.join(path.dirname(this.socketPath), 'localbridge-funnel.lock');
    try {
      const st = await fs.lstat(this.lockPath);
      if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o077) || st.size > 4096)
        throw failure('FUNNEL_LOCK_UNTRUSTED');
      let stored;
      try { stored = JSON.parse(await fs.readFile(this.lockPath, 'utf8')); } catch { throw failure('FUNNEL_LOCK_UNTRUSTED'); }
      if (stored.version !== 1 || !stored.nonce) throw failure('FUNNEL_LOCK_UNTRUSTED');
      const matchesManaged = managed && !stored.retainOnOwnerLoss && stored.owner?.pid === managedOwner.pid && await confirmedAlive(stored.owner) &&
        stored.child && await confirmedAlive(stored.child) &&
        (empty(config) || (typeof stored.foregroundId === 'string' && ownedRoute(config, host, managedOwner.port, stored.foregroundId)));
      if (managed && !matchesManaged) throw failure('FUNNEL_RESTART_OWNER_UNVERIFIED');
      if (!matchesManaged && stored.nonce !== this.lease?.nonce && (stored.retainOnOwnerLoss || await alive(stored.owner) || (stored.child && await alive(stored.child))))
        throw failure('FUNNEL_OWNER_ACTIVE');
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      if (managed) throw failure('FUNNEL_RESTART_OWNER_UNVERIFIED');
    }
    this.host = host; this.baseUrl = 'https://' + host;
    return { ready: true };
  }
  async takeLease({ retainOnOwnerLoss = false } = {}) {
    this.lockPath = path.join(path.dirname(this.socketPath), 'localbridge-funnel.lock');
    this.lease = { version: 1, nonce: crypto.randomUUID(), owner: await processMark(process.pid), child: null, foregroundId: null, ...(retainOnOwnerLoss ? { retainOnOwnerLoss: true } : {}) };
    for (let i = 0; i < 2; i++) {
      try { await fs.writeFile(this.lockPath, JSON.stringify(this.lease), { flag: 'wx', mode: 0o600 }); return; }
      catch (e) { if (e.code !== 'EEXIST') throw failure('FUNNEL_LOCK_UNAVAILABLE'); }
      const st = await fs.lstat(this.lockPath);
      if (!st.isFile() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o077) || st.size > 4096)
        throw failure('FUNNEL_LOCK_UNTRUSTED');
      let old; const before = await fs.readFile(this.lockPath, 'utf8');
      try { old = JSON.parse(before); } catch { throw failure('FUNNEL_LOCK_UNTRUSTED'); }
      if (retainOnOwnerLoss || old.retainOnOwnerLoss || old.version !== 1 || !old.nonce || await alive(old.owner) || (old.child && await alive(old.child)))
        throw failure('FUNNEL_OWNER_ACTIVE');
      if (!empty(await this.rules())) throw failure('FUNNEL_EXISTING_OR_UNKNOWN_CONFIG');
      const latest = await fs.lstat(this.lockPath);
      if (latest.ino !== st.ino || latest.dev !== st.dev || await fs.readFile(this.lockPath, 'utf8') !== before)
        throw failure('FUNNEL_LOCK_CHANGED');
      await fs.unlink(this.lockPath);
    }
    throw failure('FUNNEL_LOCK_UNAVAILABLE');
  }
  async releaseLease() {
    if (!this.lockPath || !this.lease) return false;
    try {
      const stored = JSON.parse(await fs.readFile(this.lockPath, 'utf8'));
      if (stored.nonce !== this.lease.nonce) return false;
      await fs.unlink(this.lockPath);
      return true;
    } catch { return false; }
  }
  async writeLease() {
    const temporary = this.lockPath + '.' + this.lease.nonce;
    try {
      await fs.writeFile(temporary, JSON.stringify(this.lease), { flag: 'wx', mode: 0o600 });
      await fs.rename(temporary, this.lockPath);
    } finally { await fs.unlink(temporary).catch(() => {}); }
  }
  start(port) {
    if (this.desired || this.stopping) throw failure('FUNNEL_ALREADY_STARTED');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw failure('INVALID_PORT');
    this.port = port; this.desired = true; this.state = 'starting'; this.changed();
    this.task = this.attempt(true); return this.task;
  }
  async attempt(first = false) {
    try {
      await this.prepare();
      if (!this.desired) throw failure('FUNNEL_STOPPED');
      if (first) {
        await this.takeLease();
        if (!this.desired) throw failure('FUNNEL_STOPPED');
        await this.prepare();
      }
      if (!this.desired) throw failure('FUNNEL_STOPPED');
      const child = this.spawn(this.executable, ['--socket=' + this.socketPath, 'funnel', '--https=443', 'http://127.0.0.1:' + this.port],
        { stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true });
      this.child = child;
      this.childClosed = new Promise(resolve => { child.once('close', resolve); child.once('error', resolve); });
      // No stderr parsing: first-use CLI output can contain private management URLs.
      if (child.pid) {
        this.lease.child = await processMark(child.pid);
        await this.writeLease();
      }
      let exited = false, connected = false;
      this.childClosed.then(() => { exited = true; if (this.desired && connected) void this.disconnected(child); });
      const deadline = performance.now() + this.startMs;
      while (this.desired && performance.now() < deadline) {
        if (exited) throw failure('FUNNEL_CLI_EXITED');
        const config = await this.rules();
        const id = ownedRoute(config, this.host, this.port);
        if (id) {
          this.sessionId = id; this.lease.foregroundId = id; await this.writeLease();
          if (!this.desired) throw failure('FUNNEL_STOPPED');
          if (exited) throw failure('FUNNEL_CLI_EXITED');
          connected = true; this.url = this.baseUrl; this.state = 'running'; this.error = null;
          this.cleanup = { state: 'pending' }; this.health = { state: 'checking' }; this.changed();
          if (this.healthMs > 0) {
            void this.probe(); this.healthTimer = setInterval(() => void this.probe(), this.healthMs);
          }
          this.log('tunnel.connected', { outcome: 'foreground' }); return this.url;
        }
        if (!empty(config)) throw failure('FUNNEL_UNEXPECTED_CONFIG');
        await delay(this.pollMs, null, { signal: this.controller.signal });
      }
      throw failure('FUNNEL_START_TIMEOUT');
    } catch (e) {
      if (!this.desired) throw failure('FUNNEL_STOPPED');
      const code = /^FUNNEL_[A-Z_]+$/.test(e.message) ? e.message : 'FUNNEL_START_FAILED';
      try { this.options.onUnsafe?.(code); } catch {}
      await this.endChild();
      this.state = 'error'; this.url = null; this.error = code;
      this.health = { state: 'unknown' }; this.changed();
      this.log('tunnel.disconnected', { outcome: this.error }); throw failure(this.error);
    }
  }
  async disconnected(child) {
    if (this.child !== child || !this.desired || this.reconnecting) return;
    this.reconnecting = true; this.sessionId = null; this.url = null;
    clearInterval(this.healthTimer); this.probeController?.abort();
    try {
      if (!empty(await this.rules())) throw failure('FUNNEL_RULES_REMAIN');
      if (!this.desired) return;
      this.state = 'reconnecting'; this.health = { state: 'checking' }; this.retryCount++;
      this.changed();
      await delay(this.retryDelays[Math.min(this.retryCount - 1, this.retryDelays.length - 1)], null, { signal: this.controller.signal });
      if (this.desired) { this.task = this.attempt(); await this.task; }
    } catch (e) {
      if (this.desired) {
        this.state = 'error'; this.error = /^FUNNEL_[A-Z_]+$/.test(e.message) ? e.message : 'FUNNEL_RECONNECT_FAILED'; this.changed();
        try { this.options.onUnsafe?.(this.error); } catch {}
      }
    } finally { this.reconnecting = false; }
  }
  async probe() {
    if (!this.desired || !this.url || this.probing) return;
    this.probing = true; const child = this.child;
    this.probeController = new AbortController();
    // An exited CLI legitimately removes its foreground rules. A query started
    // before that exit must not turn the normal reconnect into a route failure.
    const current = () => this.desired && this.child === child && child.exitCode == null && child.signalCode == null;
    try {
      const config = await this.rules();
      if (!current()) return;
      if (!ownedRoute(config, this.host, this.port, this.sessionId)) throw failure('FUNNEL_ROUTE_CHANGED');
      const r = await this.fetch(this.url + '/healthz', { redirect: 'error', signal: AbortSignal.any([this.probeController.signal, AbortSignal.timeout(7000)]) });
      if (!r.ok || (await r.json()).service !== 'LocalBridge-Linux') throw failure('FUNNEL_HTTPS_UNREACHABLE');
      if (current()) { this.state = 'running'; this.health = { state: 'healthy' }; this.error = null; this.retryCount = 0; this.changed(); }
    } catch (e) {
      if (current()) {
        if (e.message === 'FUNNEL_ROUTE_CHANGED') {
          try { this.options.onUnsafe?.('FUNNEL_ROUTE_CHANGED'); } catch {}
          void this.stop(); return;
        }
        this.state = 'degraded'; this.health = { state: 'unreachable' }; this.error = 'FUNNEL_PUBLIC_CHECK_FAILED'; this.changed();
      }
    } finally { this.probing = false; }
  }
  async endChild() {
    const child = this.child;
    if (!child) return true;
    for (const [signal, ms] of [['SIGTERM', this.graceMs], ['SIGKILL', this.killMs]]) {
      if (child.exitCode != null || child.signalCode != null) break;
      try { child.kill(signal); } catch {}
      let timer;
      try { await Promise.race([this.childClosed, new Promise(resolve => { timer = setTimeout(resolve, ms); })]); }
      finally { clearTimeout(timer); }
    }
    return child.exitCode != null || child.signalCode != null;
  }
  stop() {
    return this.stopping ||= this.close();
  }
  async close() {
    this.desired = false; this.controller.abort(); this.probeController?.abort(); clearInterval(this.healthTimer);
    this.state = 'stopping'; this.url = null; this.changed();
    // Task join and child teardown already have their own bounded timeouts. Only
    // start the rule-removal verification budget afterwards, otherwise a slow
    // teardown consumes the entire window and the loop below never runs once.
    await this.task?.catch(() => {});
    const exited = await this.endChild();
    const deadline = performance.now() + this.cleanupMs;
    let verified = false;
    while (true) {
      const timeout = Math.max(1, Math.ceil(Math.min(this.queryMs, Math.max(1, deadline - performance.now()))));
      try { if (empty(await this.rules(true, timeout))) { verified = true; break; } }
      catch { break; }
      if (performance.now() >= deadline) break;
      await delay(Math.min(this.pollMs, Math.max(0, deadline - performance.now())));
    }
    this.cleanup = { state: verified && exited ? 'verified' : 'warning', code: verified && exited ? null : 'FUNNEL_CLEANUP_UNVERIFIED',
      scope: 'local-daemon', childExitObserved: exited, daemonConfigClearObserved: verified, externalReachability: 'unverified' };
    this.state = this.cleanup.state === 'verified' ? 'off' : 'cleanup-warning';
    this.error = this.cleanup.code; this.health = { state: 'stopped' };
    if (this.cleanup.state === 'verified') await this.releaseLease();
    this.changed(); return this.cleanup;
  }
}
module.exports = { Funnel, funnelOptions, ownedRoute };
