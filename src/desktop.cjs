'use strict';
// Desktop control through a persistent SYSTEM-python helper (src/atspi_helper.py):
// AT-SPI element tools for accessible (GTK) apps, and X11 screenshot/mouse/keyboard for any top-level window.
// One exclusive lease across all sessions: the holder may only touch its acquired window; X11 input requires that
// window to be focused and coordinates to come from a fresh screenshot of it (checked by the helper).
// The helper gets a minimal desktop environment (DISPLAY, session bus); command jobs never receive these variables.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LEASE_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_LINE = 8 * 1024 * 1024;

function desktopEnv(base = process.env) {
  const uid = typeof process.getuid === 'function' ? process.getuid() : 1000;
  const runtime = base.XDG_RUNTIME_DIR || '/run/user/' + uid;
  let display = base.DISPLAY;
  if (!display) {
    try {
      const x = fs.readdirSync('/tmp/.X11-unix').filter(n => /^X\d+$/.test(n)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
      if (x.length) display = ':' + x[0].slice(1);
    } catch { /* no X server socket */ }
  }
  const env = { PATH: '/usr/bin:/bin', HOME: base.HOME || os.homedir(), LANG: base.LANG || 'C.UTF-8', XDG_RUNTIME_DIR: runtime,
    DBUS_SESSION_BUS_ADDRESS: base.DBUS_SESSION_BUS_ADDRESS || 'unix:path=' + runtime + '/bus' };
  if (display) env.DISPLAY = display;
  if (base.XAUTHORITY) env.XAUTHORITY = base.XAUTHORITY;
  else {
    const gdm = '/run/user/' + uid + '/gdm/Xauthority';  // GDM keeps the session cookie here; SSH/systemd shells lack XAUTHORITY
    try { if (fs.statSync(gdm).isFile()) env.XAUTHORITY = gdm; } catch { /* not a GDM session */ }
  }
  return env;
}

class DesktopHelper {
  constructor({ command, args, env, timeoutMs } = {}) {
    this.command = command || process.env.LB_SYSTEM_PYTHON || '/usr/bin/python3';
    this.args = args || ['-I', path.join(__dirname, 'atspi_helper.py')];
    this.env = env || desktopEnv();
    this.timeoutMs = timeoutMs || REQUEST_TIMEOUT_MS;
    this.child = null;
    this.pending = new Map();
    this.seq = 0;
    this.queue = Promise.resolve();
  }
  _start() {
    const child = spawn(this.command, this.args, { env: this.env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;
    let buf = '', fatal = null;
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      buf += chunk;
      if (buf.length > MAX_LINE) { fatal = 'DESKTOP_ERROR: helper output too large'; child.kill('SIGKILL'); return; }
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let msg; try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id === null || msg.id === undefined) { fatal = String(msg.error || 'DESKTOP_UNAVAILABLE'); continue; }
        const p = this.pending.get(msg.id);
        if (!p) continue;
        this.pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.ok) p.resolve(msg.result); else p.reject(new Error(String(msg.error || 'DESKTOP_ERROR').slice(0, 300)));
      }
    });
    child.stderr.on('data', () => {});  // diagnostics are not forwarded to remote clients
    child.stdin.on('error', () => {});
    const fail = err => {
      if (this.child === child) this.child = null;
      for (const [id, p] of this.pending) if (p.child === child) { clearTimeout(p.timer); this.pending.delete(id); p.reject(new Error(fatal || err)); }
    };
    child.on('error', () => fail('DESKTOP_UNAVAILABLE: system python not found (set LB_SYSTEM_PYTHON)'));
    child.on('exit', () => fail('DESKTOP_UNAVAILABLE: helper exited'));
  }
  request(op, args = {}, { timeoutMs } = {}) {
    const run = () => new Promise((resolve, reject) => {
      if (!this.child) this._start();
      const id = ++this.seq;
      const child = this.child;
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        reject(new Error('DESKTOP_TIMEOUT: helper did not answer; inspect the screen state before retrying'));
        if (this.child === child) this.child = null;  // the next request starts a fresh helper
        child.kill('SIGKILL');
      }, timeoutMs || this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer, child });
      child.stdin.write(JSON.stringify({ id, op, args }) + '\n');
    });
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }
  stop() {
    const child = this.child;
    this.child = null;
    if (child) { child.stdin.end(); child.kill('SIGTERM'); }
  }
}

const X_OPS = new Set(['screenshot', 'move', 'click', 'drag', 'scroll', 'type_text', 'press_keys']);

class DesktopManager {
  constructor({ helper, audit, leaseMs = LEASE_MS, now = Date.now } = {}) {
    this.helper = helper || new DesktopHelper();
    this.audit = audit;
    this.leaseMs = leaseMs;
    this.now = now;
    this.lease = null;
  }
  async _event(event, workspaceId, outcome) {
    await this.audit?.record({ event, workspaceId, tool: 'desktop_acquire', outcome }).catch(() => {});
  }
  _leaseFor(owner) {
    const l = this.lease;
    if (!l || l.owner !== owner) throw new Error('DESKTOP_NOT_ACQUIRED: call desktop_list_windows, then desktop_acquire');
    if (this.now() >= l.expires) { void this.release(owner, 'expired'); throw new Error('DESKTOP_LEASE_EXPIRED: acquire the window again'); }
    l.expires = this.now() + this.leaseMs;
    return l;
  }
  listWindows() { return this.helper.request('list_windows'); }
  // Install the lease for a resolved window (helper acquire_info result), focus it and notify the board on change.
  async _take(owner, workspace, info) {
    const prev = this.lease;
    const changed = !prev || prev.owner !== owner || prev.window !== info.windowRef || prev.xid !== info.windowId;
    this.lease = { owner, workspaceId: workspace.id, window: info.windowRef ?? null, xid: info.windowId ?? null, pid: info.pid,
      title: info.title, expires: this.now() + this.leaseMs };
    await this.helper.request('forget_shots').catch(() => {});  // coordinates never refer to an older lease's screenshot
    let focused = null, screenLocked = false;
    if (info.windowId) {
      const r = await this.helper.request('activate', { xid: Number(info.windowId) }).catch(() => ({ activated: false }));
      focused = r.activated; screenLocked = !!r.screenLocked;
    }
    let notified = false;
    if (changed) {
      await this._event('desktop.acquired', workspace.id, null);
      notified = await this.helper.request('notify', { summary: 'LocalBridge: remote control active',
        body: workspace.name + ' now controls "' + info.title + '". Emergency stop: scripts/lb panic' }).then(r => r.shown, () => false);
    }
    return { windowRef: info.windowRef ?? null, windowId: info.windowId ?? null, title: info.title, pid: info.pid,
      elementTools: !!info.windowRef, screenTools: !!info.windowId, focused,
      leaseSeconds: Math.round(this.leaseMs / 1000), boardNotified: notified,
      ...(screenLocked ? { screenLocked: true, note: 'The board screen is locked: screenshots, mouse and keyboard are refused until someone unlocks it at the board. uia_* element tools work. Do not try to unlock it.' } : {}) };
  }
  async acquire(owner, workspace, target = {}) {
    if (typeof target !== 'object' || target === null) target = { windowRef: target };  // v0.4 call style
    const { windowRef, windowId } = target;
    if ((windowRef === undefined) === (windowId === undefined)) throw new Error('INVALID_WINDOW: give exactly one of windowRef or windowId from desktop_list_windows');
    const l = this.lease;
    if (l && l.owner !== owner && this.now() < l.expires) throw new Error('BUSY: the desktop is controlled by another session');
    if (l && l.owner !== owner) await this.release(l.owner, 'expired');
    const info = await this.helper.request('acquire_info', windowRef !== undefined ? { windowRef } : { windowId: String(windowId) });
    if (this.lease && this.lease.owner !== owner) throw new Error('BUSY: the desktop is controlled by another session');
    return this._take(owner, workspace, info);
  }
  async release(owner, reason = 'released') {
    if (!this.lease || this.lease.owner !== owner) return { released: false };
    const { workspaceId } = this.lease;
    this.lease = null;
    await this.helper.request('forget_shots').catch(() => {});
    await this._event('desktop.released', workspaceId, reason);
    return { released: true };
  }
  async releaseAll(reason) { if (this.lease) await this.release(this.lease.owner, reason); }
  // Element (AT-SPI) tools.
  op(owner, name, args) {
    const l = this._leaseFor(owner);
    if (!l.window) throw new Error('NOT_ACCESSIBLE: this window exposes no accessibility tree; use desktop_screenshot and desktop_click/desktop_type_text');
    return this.helper.request(name, { ...args, window: l.window });
  }
  // Screen (X11) tools: the helper re-checks existence, pid, focus and screenshot geometry before any input.
  xop(owner, name, args = {}) {
    if (!X_OPS.has(name)) throw new Error('UNKNOWN_OP');
    const l = this._leaseFor(owner);
    if (!l.xid) throw new Error('NO_X11_WINDOW: this window has no X11 window id; use the uia_* element tools');
    const timeoutMs = name === 'drag' ? 20000 : name === 'type_text' ? 30000 : undefined;
    return this.helper.request(name, { ...args, xid: Number(l.xid), pid: l.pid }, { timeoutMs });
  }
  async screenshot(owner, format = 'png') {
    const r = await this.xop(owner, 'screenshot', { format });
    const l = this.lease;
    return { __image: { data: r.image, mimeType: r.mimeType },
      metadata: { width: r.width, height: r.height, screenBounds: r.screenBounds, coordinates: r.coordinates,
        windowId: l?.xid ?? null, windowRef: l?.window ?? null, title: l?.title } };
  }
  // Wait for a new window of the leased process (e.g. a dialog opened by the last action), move the lease to it and
  // return its screenshot. The action that opened it is never repeated.
  async waitWindow(owner, workspace, { title, pid, timeoutMs = 5000 }) {
    const l = this._leaseFor(owner);
    const wanted = pid ?? l.pid;
    const found = await this.helper.request('wait_window', { title, pid: wanted, timeoutMs }, { timeoutMs: timeoutMs + 5000 });
    if (!this.lease || this.lease.owner !== owner) throw new Error('DESKTOP_NOT_ACQUIRED: the lease ended while waiting');
    const info = await this.helper.request('acquire_info', { windowId: found.windowId });
    const taken = await this._take(owner, workspace, info);
    let shot;
    try { shot = await this.screenshot(owner); }
    catch (e) { return { ...taken, screenshotError: String(e.message).slice(0, 200) }; }
    return { __image: shot.__image, metadata: { ...taken, ...shot.metadata } };
  }
  // Called by the server watchdog with the freshly loaded config (null if unreadable).
  async enforce(list, allowedFn) {
    const l = this.lease;
    if (!l) return;
    const w = list && list.find(x => x.id === l.workspaceId);
    if (!w || !allowedFn(w)) return this.releaseAll('revoked');
    if (this.now() >= l.expires) return this.releaseAll('expired');
  }
  async stop() { await this.releaseAll('stopped'); this.helper.stop(); }
}

module.exports = { DesktopHelper, DesktopManager, desktopEnv, LEASE_MS };
