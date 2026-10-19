'use strict';
// Cloudflare Quick / locally managed Named Tunnel manager with automatic reconnect.
// A reconnect yields a NEW random hostname; addressChanged tells the owner to send the new URL to the client.
// cloudflared output is kept only in memory (never written to disk) and --loglevel debug is never used,
// because request URLs contain bearer tokens.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function defaultExecutable() {
  const candidates = [process.env.LB_CLOUDFLARED,
    path.join(os.homedir(), '.local', 'opt', 'cloudflared-2026.9.3', 'cloudflared'), '/usr/local/bin/cloudflared', '/usr/bin/cloudflared'];
  return candidates.find(p => p && fs.existsSync(p)) || 'cloudflared';
}

function namedOptions({ baseUrl, configPath, tunnelName } = {}) {
  if (typeof baseUrl !== 'string' || !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(baseUrl) ||
      typeof tunnelName !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(tunnelName) ||
      typeof configPath !== 'string' || !path.isAbsolute(configPath)) throw new Error('NAMED_TUNNEL_CONFIG_INVALID');
  const st = fs.lstatSync(configPath);
  if (!st.isFile() || st.isSymbolicLink() || st.size > 128 * 1024 || (st.mode & 0o077) ||
      (process.getuid && st.uid !== process.getuid())) throw new Error('NAMED_TUNNEL_CONFIG_PERMISSIONS');
  return { baseUrl, configPath: fs.realpathSync(configPath), tunnelName };
}

// Only allowlisted diagnoses leave this module. Raw cloudflared output can contain
// request URLs/credentials, so never put its error text in status or audit files.
function diagnose(output) {
  if (/proxyconnect|proxy connection (?:failed|refused)/i.test(output)) return {
    code: 'PROXY_CONNECT_FAILED', message: 'The configured HTTP proxy could not be reached.',
    recovery: 'Check the existing proxy process and the service proxy environment; do not change workspace permissions.' };
  if (/x509:|certificate signed by unknown authority/i.test(output)) return {
    code: 'TLS_CERTIFICATE_ERROR', message: 'TLS certificate verification failed.', recovery: 'Check the trusted CA configuration; do not disable certificate verification.' };
  if (/\b429\b|too many requests/i.test(output)) return {
    code: 'QUICK_API_RATE_LIMIT', message: 'Cloudflare rejected a request with a rate limit.', recovery: 'Wait for backoff; avoid repeatedly restarting and requesting new Quick Tunnel addresses.' };
  if (/DNS query failed|no such host|lookup .*(?:timeout|server misbehaving)/i.test(output)) return {
    code: 'DNS_FAILURE', message: 'Cloudflare hostname or edge discovery failed.', recovery: 'Check device DNS and network connectivity; restarting the MCP runtime is unnecessary.' };
  if (/quic/i.test(output) && /failed to dial|failed to accept|timeout:|handshake did not complete/i.test(output)) return {
    code: 'QUIC_CONNECTION_FAILED', message: 'QUIC failed to establish or maintain its connection.',
    recovery: 'Use HTTP/2 on this network (LB_TUNNEL_PROTOCOL=http2); HTTP/2 still needs outbound TCP 7844.' };
  if (/dial tcp .*7844.*(?:timeout|refused)|unable to establish connection with Cloudflare edge/i.test(output)) return {
    code: 'EDGE_TCP_CONNECT_FAILED', message: 'The Cloudflare edge TCP connection failed.',
    recovery: 'Check outbound TCP 7844 to Cloudflare; an ordinary HTTPS proxy setting does not guarantee edge transport connectivity.' };
  if (/failed to request quick Tunnel|failed to create quick Tunnel/i.test(output)) return {
    code: 'QUICK_API_REQUEST_FAILED', message: 'The Quick Tunnel allocation request failed.',
    recovery: 'Check access to api.trycloudflare.com and the existing proxy/network, then allow automatic backoff.' };
  return null;
}

class Tunnel {
  constructor(log = () => {}, options = {}) {
    this.log = log;
    this.spawn = options.spawn || spawn;
    this.fetch = options.fetch || globalThis.fetch;
    this.executable = options.executable || defaultExecutable();
    this.protocol = options.protocol || process.env.LOCALBRIDGE_TUNNEL_PROTOCOL || 'auto';
    if (!['auto', 'quic', 'http2'].includes(this.protocol)) throw new Error('INVALID_TUNNEL_PROTOCOL');
    this.effectiveProtocol = null; this.diagnostic = null;
    this.mode = options.mode || 'quick';
    if (!['quick', 'named'].includes(this.mode)) throw new Error('INVALID_TUNNEL_MODE');
    this.named = this.mode === 'named' ? namedOptions(options) : null;
    // In auto mode cloudflared may need its QUIC backoff before HTTP/2 fallback.
    // Do not kill it at the previous 90-second deadline before that can finish.
    this.startTimeout = options.startTimeoutMs ?? (this.protocol === 'auto' ? 180000 : 90000);
    this.healthInterval = options.healthIntervalMs ?? 15000;
    this.retryDelays = options.retryDelays || [1000, 2000, 5000, 10000, 30000];
    this.killGraceMs = options.killGraceMs ?? 5000;
    this.onChange = options.onChange || (() => {});
    this.child = null; this.url = null; this.lastUrl = null; this.addressChanged = false;
    this.state = 'stopped'; this.error = null; this.health = { state: 'unknown' };
    this.desired = false; this.generation = 0; this.retryCount = 0; this.retryTimer = null; this.healthTimer = null;
    this.pending = null; this.probing = false; this.failures = 0; this.connectedAt = null;
  }
  status() {
    return { state: this.state, mode: this.mode, url: this.url, addressChanged: this.addressChanged, retryCount: this.retryCount,
      protocol: this.protocol, effectiveProtocol: this.effectiveProtocol, diagnostic: this.diagnostic,
      health: this.health, error: this.error, connectedAt: this.connectedAt };
  }
  changed() { try { this.onChange(this.status()); } catch {} }
  start(port) {
    if (this.desired) throw new Error('TUNNEL_ALREADY_RUNNING');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('INVALID_PORT');
    this.desired = true; this.port = port; this.retryCount = 0; this.error = null; this.generation++;
    return this.attempt(this.generation);
  }
  attempt(generation) {
    this.state = this.retryCount ? 'reconnecting' : 'starting'; this.url = null; this.health = { state: 'checking' }; this.failures = 0;
    this.effectiveProtocol = this.protocol === 'auto' ? null : this.protocol;
    this.changed();
    return new Promise((resolve, reject) => {
      let tail = '', logBuffer = '', host = this.named?.baseUrl || null, registered = false, settled = false, closed = false;
      const argv = this.named
        ? ['tunnel', '--config', this.named.configPath, '--no-autoupdate', '--protocol', this.protocol, 'run', this.named.tunnelName]
        : ['tunnel', '--no-autoupdate', '--protocol', this.protocol, '--url', `http://127.0.0.1:${this.port}`];
      const child = this.spawn(this.executable, argv,
        { stdio: ['ignore', 'pipe', 'pipe'] });
      this.child = child;
      const current = () => this.desired && this.generation === generation && this.child === child;
      const finish = error => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        if (this.pending === cancel) this.pending = null;
        error ? reject(error) : resolve(host);
      };
      const cancel = () => finish(new Error('TUNNEL_STOPPED'));
      this.pending = cancel;
      const disconnected = (error, fatal = false) => {
        if (closed) return;
        closed = true; finish(error);
        if (this.child !== child) return;
        this.child = null; this.url = null; this.connectedAt = null;
        clearInterval(this.healthTimer); this.healthTimer = null;
        this.health = { state: 'unreachable' }; this.error = error.message;
        this.log('tunnel.disconnected', { outcome: String(error.message).slice(0, 80) });
        if (fatal) this.desired = false;
        if (this.desired && this.generation === generation) this.schedule(generation);
        else if (this.state !== 'stopped') { this.state = 'error'; this.changed(); }
      };
      const timer = setTimeout(() => { disconnected(new Error('TUNNEL_START_TIMEOUT')); this.terminate(child); }, this.startTimeout);
      timer.unref?.();
      const output = b => {
        if (!current()) return;
        tail = (tail + b.toString()).slice(-12000);
        logBuffer = (logBuffer + b.toString()).slice(-16384);
        const lines = logBuffer.split(/\r?\n/);
        logBuffer = lines.pop();
        for (const line of lines) {
          const protocol = line.match(/(?:Initial protocol |fallback protocol )(quic|http2)/i);
          if (protocol) this.effectiveProtocol = protocol[1].toLowerCase();
          const diagnostic = diagnose(line);
          if (diagnostic && diagnostic.code !== this.diagnostic?.code) {
            this.diagnostic = diagnostic;
            this.log('tunnel.diagnostic', { outcome: diagnostic.code });
            this.changed();
          }
        }
        if (!this.named) host = tail.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/ig)?.find(h => !/\/\/api\.trycloudflare\.com/i.test(h)) || host;
        if (/Registered tunnel connection/i.test(tail)) registered = true;
        if (host && registered && !settled) {
          this.addressChanged = !!(this.lastUrl && this.lastUrl !== host);
          if (this.addressChanged) this.log('tunnel.changed', {});
          this.url = host; this.lastUrl = host; this.state = 'running'; this.error = null; this.connectedAt = new Date().toISOString();
          this.log('tunnel.connected', { outcome: this.retryCount > 0 ? 'recovered' : 'first' });
          finish(); this.changed();
          if (this.healthInterval > 0) {
            void this.probe();
            this.healthTimer = setInterval(() => void this.probe(), this.healthInterval);
            this.healthTimer.unref?.();
          }
        }
      };
      child.stdout.on('data', output); child.stderr.on('data', output);
      child.on('error', e => disconnected(new Error('CLOUDFLARED_' + (e.code || 'ERROR')), e.code === 'ENOENT' || e.code === 'EACCES'));
      child.on('close', code => disconnected(new Error('CLOUDFLARED_EXITED_' + code)));
    });
  }
  schedule(generation) {
    this.retryCount++;
    const delay = this.retryDelays[Math.min(this.retryCount - 1, this.retryDelays.length - 1)];
    this.state = 'reconnecting';
    this.log('tunnel.retry', { outcome: 'attempt_' + this.retryCount, ms: delay });
    this.changed();
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.desired && this.generation === generation) void this.attempt(generation).catch(() => {});
    }, delay);
    this.retryTimer.unref?.();
  }
  async probe() {
    if (!this.desired || !this.url || this.probing) return;
    this.probing = true;
    const url = this.url, child = this.child, generation = this.generation, start = Date.now();
    try {
      const r = await this.fetch(url + '/healthz', { signal: AbortSignal.timeout(7000), redirect: 'error' });
      let data; try { data = await r.json(); } catch {}
      if (this.child !== child || this.generation !== generation) return;
      if (!r.ok || data?.service !== 'LocalBridge-Linux') throw new Error('PUBLIC_HEALTH_HTTP_' + r.status);
      const wasBad = this.health.state !== 'healthy';
      this.health = { state: 'healthy', latencyMs: Date.now() - start, checkedAt: new Date().toISOString() };
      this.state = 'running'; this.error = null; this.diagnostic = null; this.failures = 0; this.retryCount = 0;
      if (wasBad) this.changed();
    } catch (e) {
      if (this.child !== child || this.generation !== generation) return;
      this.failures++;
      this.health = { state: 'unreachable', checkedAt: new Date().toISOString(), failures: this.failures, reason: String(e.cause?.code || e.message).slice(0, 120) };
      this.state = 'degraded';
      this.error = 'PUBLIC_SELF_CHECK_FAILED: keeping current address; the client may still reach it';
      if (this.failures === 1 || this.failures % 40 === 0) this.log('tunnel.unhealthy', { outcome: 'failures_' + this.failures });
      this.changed();
      // Never rotate a temporary address merely because a health request failed.
    } finally { this.probing = false; }
  }
  acknowledgeAddress() { this.addressChanged = false; this.changed(); }
  terminate(child) {
    if (!child) return;
    try { child.kill('SIGTERM'); } catch {}
    const t = setTimeout(() => { try { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); } catch {} }, this.killGraceMs);
    t.unref?.();
  }
  stop() {
    this.desired = false; this.generation++;
    clearTimeout(this.retryTimer); clearInterval(this.healthTimer); this.retryTimer = null; this.healthTimer = null;
    const child = this.child; this.child = null;
    this.pending?.(); this.pending = null;
    this.url = null; this.state = 'stopped'; this.error = null; this.health = { state: 'stopped' }; this.connectedAt = null;
    this.terminate(child);
    this.changed();
    return child;
  }
}
module.exports = { Tunnel, defaultExecutable, namedOptions, diagnose };
