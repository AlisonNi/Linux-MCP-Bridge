'use strict';
const { mkTempDir } = require('../scripts/lb-temp-root.cjs');
// Desktop (AT-SPI + X11) tests without a real desktop: the REAL helper script runs with a fake backend (test/atspi_fake.py).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createApp } = require('../src/server.cjs');
const { AuditLog } = require('../src/audit.cjs');
const { DesktopHelper, desktopEnv } = require('../src/desktop.cjs');

const PY = process.env.LB_TEST_PYTHON || (fsSync.existsSync('/usr/bin/python3') ? '/usr/bin/python3' : 'python3');
const HELPER = path.join(__dirname, '..', 'src', 'atspi_helper.py');
const FAKE = path.join(__dirname, 'atspi_fake.py');
const fakeHelper = (opts = {}) => new DesktopHelper({ command: PY, args: ['-I', '-B', HELPER], env: { PATH: '/usr/bin:/bin', LANG: 'C', LB_ATSPI_FAKE_MODULE: FAKE }, ...opts });

test('python core unit tests pass (python ' + PY + ')', () => {
  const out = execFileSync(PY, ['-B', path.join(__dirname, 'atspi_core_test.py')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(typeof out, 'string');
});

test('desktopEnv builds a minimal environment', () => {
  const env = desktopEnv({ HOME: '/home/x', XDG_RUNTIME_DIR: '/run/user/7', DISPLAY: ':3', SECRET: 'no', LANG: 'zh_CN.UTF-8', XAUTHORITY: '/home/x/.Xauthority' });
  assert.deepEqual(env, { PATH: '/usr/bin:/bin', HOME: '/home/x', LANG: 'zh_CN.UTF-8', XDG_RUNTIME_DIR: '/run/user/7', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/7/bus', DISPLAY: ':3', XAUTHORITY: '/home/x/.Xauthority' });
});

test('helper protocol, unicode round trip, timeout restart and missing python', async ctx => {
  const h = fakeHelper();
  const ping = await h.request('ping');
  assert.equal(ping.helper, 'desktop'); assert.equal(ping.fake, true);
  const wins = (await h.request('list_windows')).windows;
  const g = wins.find(w => w.app === 'gedit').windowRef;
  const text = (await h.request('find', { window: g, role: 'text' })).elements[0].ref;
  await h.request('set_value', { window: g, ref: text, value: '板子 ✓ "quote"\nline2' });
  assert.equal((await h.request('read_text', { window: g, ref: text })).text, '板子 ✓ "quote"\nline2');
  await assert.rejects(h.request('bogus'), /UNKNOWN_OP/);
  const [a, b] = await Promise.all([h.request('ping'), h.request('list_windows')]);
  assert.equal(a.helper, 'desktop'); assert.equal(b.windows.length, 3);
  h.stop();
  const hang = new DesktopHelper({ command: process.execPath, args: ['-e', 'setInterval(()=>{},1000)'], env: {}, timeoutMs: 300 });
  await assert.rejects(hang.request('ping'), /DESKTOP_TIMEOUT/);
  await assert.rejects(hang.request('ping'), /DESKTOP_TIMEOUT/);  // restarted, still hanging, still bounded
  hang.stop();
  const missing = new DesktopHelper({ command: '/nonexistent/python3', env: {} });
  await assert.rejects(missing.request('ping'), /DESKTOP_UNAVAILABLE/);
  const broken = new DesktopHelper({ command: process.execPath, args: ['-e', 'console.log(JSON.stringify({id:null,ok:false,error:"DESKTOP_UNAVAILABLE: no gi"}))'], env: {} });
  await assert.rejects(broken.request('ping'), /DESKTOP_UNAVAILABLE: no gi/);
});

async function setup(testContext, { desktop = true, leaseMs, lockFile } = {}) {
  const base = await mkTempDir('.lb-desk-');
  let bridge, http, stopping;
  const stop = () => stopping ||= (async () => {
    try { await bridge?.close(); }
    finally { if (http) { http.closeAllConnections(); await new Promise(resolve => http.close(resolve)); } }
  })();
  testContext.after(async () => {
    try { await stop(); }
    finally { await fs.rm(base, { recursive: true, force: true }); }
  });
  if (lockFile === true) lockFile = path.join(base, 'screen.lock');
  const root = path.join(base, 'ws'); await fs.mkdir(root, { mode: 0o700 });
  const cfgDir = path.join(base, 'cfg'); await fs.mkdir(cfgDir, { mode: 0o700 });
  const stateDir = path.join(base, 'state'); await fs.mkdir(stateDir, { mode: 0o700 });
  const token = crypto.randomBytes(32).toString('hex');
  const configPath = path.join(cfgDir, 'workspaces.json');
  const ws = { id: 'd1', name: 'desk test', root, token, enabled: true, write: false, shell: false, desktop };
  const writeConfig = async patch => {
    const tmp = configPath + '.tmp'; await fs.writeFile(tmp, JSON.stringify({ version: 1, workspaces: [{ ...ws, ...patch }] }), { mode: 0o600 });
    await fs.rename(tmp, configPath);
  };
  await writeConfig({});
  const auditPath = path.join(stateDir, 'audit.jsonl');
  bridge = createApp({ configPath, audit: new AuditLog(auditPath), desktopHelper: fakeHelper(lockFile ? { env: { PATH: '/usr/bin:/bin', LANG: 'C', LB_ATSPI_FAKE_MODULE: FAKE, LB_ATSPI_FAKE_LOCKFILE: lockFile } } : {}),
    desktopLeaseMs: leaseMs });
  http = await new Promise(r => { const s = bridge.app.listen(0, '127.0.0.1', () => r(s)); });
  const url = 'http://127.0.0.1:' + http.address().port + '/mcp/' + token;
  return { url, writeConfig, auditPath, bridge, stop, lockFile };
}
const H = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
async function session(url) {
  const r = await fetch(url, { method: 'POST', headers: H, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } }) });
  assert.equal(r.status, 200);
  const sid = r.headers.get('mcp-session-id');
  await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  let n = 10;
  const rpc = async (method, params) => (await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': sid }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) })).json();
  const call = async (name, args = {}) => {
    const d = await rpc('tools/call', { name, arguments: args });
    if (d.error) return { isError: true, text: d.error.message };
    const c = d.result.content;
    if (!d.result.isError && c[0].type === 'image') return { isError: false, image: c[0], json: JSON.parse(c[1].text) };
    const text = c[0].text;
    return d.result.isError ? { isError: true, text } : { isError: false, json: JSON.parse(text) };
  };
  const tools = async () => (await rpc('tools/list', {})).result.tools.map(t => t.name);
  const close = () => fetch(url, { method: 'DELETE', headers: { ...H, 'Mcp-Session-Id': sid } });
  return { call, tools, close };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('desktop off: no desktop tools, desktop=false', async ctx => {
  const t = await setup(ctx, { desktop: false });
  try {
    const a = await session(t.url);
    const names = await a.tools();
    assert.equal(names.length, 12);
    assert.ok(!names.some(n => n.startsWith('desktop_') || n.startsWith('uia_')));
    assert.equal((await a.call('workspace_info')).json.desktop, false);
    assert.equal((await a.call('connection_info')).json.desktopAvailable, false);
  } finally { await t.stop(); }
});

test('desktop on: lease, element tools, safety checks, release on close, audit has no values', async ctx => {
  const t = await setup(ctx);
  try {
    const a = await session(t.url), b = await session(t.url);
    const names = await a.tools();
    assert.equal(names.length, 29);
    for (const n of ['desktop_list_windows', 'desktop_acquire', 'desktop_release', 'uia_dump_tree', 'uia_find_elements', 'uia_invoke', 'uia_set_value', 'uia_read_text', 'uia_focus']) assert.ok(names.includes(n), n);
    assert.equal((await a.call('workspace_info')).json.desktop, true);
    const wins = (await a.call('desktop_list_windows')).json.windows;
    assert.deepEqual(wins.map(w => w.app).sort(), ['Chromium', 'gedit', 'nautilus']);
    const g = wins.find(w => w.app === 'gedit').windowRef, nav = wins.find(w => w.app === 'nautilus').windowRef;
    assert.match((await a.call('uia_dump_tree')).text, /^DESKTOP_NOT_ACQUIRED/);
    const acq = await a.call('desktop_acquire', { windowRef: g });
    assert.equal(acq.json.title, 'Untitled Document 1 - gedit'); assert.equal(acq.json.boardNotified, true);
    assert.deepEqual([acq.json.elementTools, acq.json.screenTools, acq.json.focused], [true, true, true]);
    assert.match((await b.call('desktop_acquire', { windowRef: g })).text, /^BUSY/);
    assert.match((await b.call('uia_find_elements', { role: 'text' })).text, /^DESKTOP_NOT_ACQUIRED/);
    const tree = (await a.call('uia_dump_tree', { maxDepth: 2 })).json;
    assert.ok(tree.nodes.length >= 8 && !JSON.stringify(tree).includes('hunter2'));
    const save = (await a.call('uia_find_elements', { name: 'Save' })).json.elements[0];
    assert.equal((await a.call('uia_invoke', { ref: save.ref })).json.action, 'click');
    const text = (await a.call('uia_find_elements', { role: 'text' })).json.elements[0].ref;
    assert.equal((await a.call('uia_set_value', { ref: text, value: 'SECRET_VALUE_FOR_AUDIT_CHECK' })).json.written, true);
    assert.equal((await a.call('uia_read_text', { ref: text })).json.text, 'SECRET_VALUE_FOR_AUDIT_CHECK');
    assert.equal((await a.call('uia_focus', { ref: text })).json.focused, true);
    const pw = (await a.call('uia_find_elements', { role: 'password text' })).json.elements[0].ref;
    assert.match((await a.call('uia_read_text', { ref: pw })).text, /^PASSWORD_FIELD/);
    assert.match((await a.call('uia_set_value', { ref: pw, value: 'x' })).text, /^PASSWORD_FIELD/);
    assert.match((await a.call('uia_invoke', { ref: 999999 })).text, /^STALE_REF/);
    assert.match((await a.call('uia_find_elements', {})).text, /^INVALID_QUERY/);
    await a.call('desktop_acquire', { windowRef: nav });
    const back = (await a.call('uia_find_elements', { name: 'Back' })).json.elements[0].ref;
    await a.call('desktop_acquire', { windowRef: g });
    assert.match((await a.call('uia_invoke', { ref: back })).text, /^OUTSIDE_LEASE/);
    assert.equal((await a.call('desktop_release')).json.released, true);
    assert.equal((await b.call('desktop_acquire', { windowRef: g })).isError, false);
    await b.close();
    await sleep(100);
    assert.equal(t.bridge.desktop.lease, null);
    assert.equal((await a.call('desktop_acquire', { windowRef: g })).isError, false);
    const audit = await fs.readFile(t.auditPath, 'utf8');
    assert.ok(!audit.includes('SECRET_VALUE') && !audit.includes('gedit') && !audit.includes('Save'));
    assert.ok(audit.includes('"desktop.acquired"') && audit.includes('"session_closed"') && audit.includes('"tool":"uia_set_value"'));
  } finally { await t.stop(); }
});

test('screen tools: screenshot image, coordinate guards, input, wait_window, non-accessible windows', async ctx => {
  const t = await setup(ctx);
  try {
    const a = await session(t.url);
    const names = await a.tools();
    for (const n of ['desktop_screenshot', 'desktop_wait_window', 'desktop_move', 'desktop_click', 'desktop_drag', 'desktop_scroll', 'desktop_type_text', 'desktop_press_keys']) assert.ok(names.includes(n), n);
    const wins = (await a.call('desktop_list_windows')).json.windows;
    const g = wins.find(w => w.app === 'gedit'), c = wins.find(w => w.app === 'Chromium'), n = wins.find(w => w.app === 'nautilus');
    assert.equal(c.windowRef, null); assert.equal(c.accessible, false);
    assert.match((await a.call('desktop_screenshot')).text, /^DESKTOP_NOT_ACQUIRED/);
    assert.match((await a.call('desktop_acquire', {})).text, /^INVALID_WINDOW/);
    assert.match((await a.call('desktop_acquire', { windowRef: g.windowRef, windowId: g.windowId })).text, /^INVALID_WINDOW/);
    const acq = (await a.call('desktop_acquire', { windowId: g.windowId })).json;
    assert.equal(acq.windowRef, g.windowRef);
    assert.match((await a.call('desktop_click', { x: 5, y: 5 })).text, /^NO_SCREENSHOT/);
    const shot = await a.call('desktop_screenshot', { format: 'png' });
    assert.equal(shot.image.mimeType, 'image/png');
    assert.ok(Buffer.from(shot.image.data, 'base64').subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])));
    assert.deepEqual([shot.json.width, shot.json.height, shot.json.windowId], [800, 560, g.windowId]);
    assert.equal((await a.call('desktop_click', { x: 10, y: 10, button: 'right', count: 2 })).isError, false);
    assert.match((await a.call('desktop_click', { x: 900, y: 10 })).text, /^OUT_OF_BOUNDS/);
    assert.equal((await a.call('desktop_click', { x: 10, y: 10, button: 'middle' })).isError, true);
    // every acquire forgets earlier screenshots: coordinates must come from a screenshot of the current lease
    await a.call('desktop_acquire', { windowId: g.windowId });
    assert.match((await a.call('desktop_click', { x: 10, y: 10 })).text, /^NO_SCREENSHOT/);
    assert.equal((await a.call('desktop_screenshot')).isError, false);
    assert.equal((await a.call('desktop_drag', { startX: 1, startY: 1, endX: 50, endY: 40, durationMs: 100 })).isError, false);
    assert.equal((await a.call('desktop_scroll', { x: 5, y: 5, ticks: -2 })).json.scrolled, -2);
    assert.equal((await a.call('desktop_scroll', { x: 5, y: 5, ticks: 0 })).isError, true);
    assert.equal((await a.call('desktop_move', { x: 3, y: 3 })).isError, false);
    assert.equal((await a.call('desktop_type_text', { text: '板子 ok' })).json.typed, 5);
    assert.deepEqual((await a.call('desktop_press_keys', { keys: ['CTRL', 'A'] })).json.pressed, ['CTRL', 'A']);
    assert.equal((await a.call('desktop_press_keys', { keys: ['CTRL', 'WIN'] })).isError, true);
    assert.match((await a.call('desktop_press_keys', { keys: ['META'] })).text, /^HOTKEY_BLOCKED/);
    assert.match((await a.call('desktop_press_keys', { keys: ['CTRL', 'ALT', 'T'] })).text, /^HOTKEY_BLOCKED/);
    assert.match((await a.call('desktop_press_keys', { keys: ['ALT', 'F2'] })).text, /^HOTKEY_BLOCKED/);
    assert.equal((await a.call('desktop_press_keys', { keys: ['A', 'B', 'C', 'D', 'E'] })).isError, true);
    assert.match((await a.call('desktop_press_keys', { keys: ['CTRL', 'Z'] })).text, /^KEY_UNAVAILABLE/);
    // wait_window: the same process (default pid) has no such window; nautilus pid does
    const w0 = Date.now();
    assert.match((await a.call('desktop_wait_window', { title: 'Save As', timeoutMs: 300 })).text, /^WAIT_TIMEOUT/);
    assert.ok(Date.now() - w0 >= 250);
    const moved = await a.call('desktop_wait_window', { title: 'Home', pid: n.pid, timeoutMs: 1000 });
    assert.equal(moved.image.mimeType, 'image/png');
    assert.deepEqual([moved.json.windowId, moved.json.windowRef, moved.json.focused, moved.json.width], [n.windowId, n.windowRef, true, 700]);
    assert.equal(t.bridge.desktop.lease.xid, n.windowId);
    // a non-accessible window: screen tools only
    const ca = (await a.call('desktop_acquire', { windowId: c.windowId })).json;
    assert.deepEqual([ca.elementTools, ca.screenTools], [false, true]);
    assert.match((await a.call('uia_dump_tree')).text, /^NOT_ACCESSIBLE/);
    const cs = await a.call('desktop_screenshot', { format: 'jpeg' });
    assert.equal(cs.image.mimeType, 'image/jpeg'); assert.equal(cs.json.width, 124);
    assert.match((await a.call('desktop_acquire', { windowId: '4242' })).text, /^TARGET_CHANGED/);
    const audit = await fs.readFile(t.auditPath, 'utf8');
    assert.ok(!audit.includes('板子') && !audit.includes('Chromium'));
    assert.ok(audit.includes('"tool":"desktop_type_text"') && audit.includes('"tool":"desktop_screenshot"'));
  } finally { await t.stop(); }
});

test('locked screen: screen tools refused with SCREEN_LOCKED, element tools still work, unlock restores', async ctx => {
  const t = await setup(ctx, { lockFile: true });
  const { lockFile } = t;
  try {
    const a = await session(t.url);
    const wins = (await a.call('desktop_list_windows')).json;
    assert.equal(wins.screenLocked, false);
    const g = wins.windows.find(w => w.app === 'gedit');
    assert.equal((await a.call('desktop_acquire', { windowId: g.windowId })).json.focused, true);
    assert.equal((await a.call('desktop_screenshot')).isError, false);
    await fs.writeFile(lockFile, '');
    assert.equal((await a.call('desktop_list_windows')).json.screenLocked, true);
    for (const [n, args] of [['desktop_screenshot', {}], ['desktop_click', { x: 5, y: 5 }], ['desktop_move', { x: 5, y: 5 }],
      ['desktop_scroll', { x: 5, y: 5, ticks: 1 }], ['desktop_drag', { startX: 1, startY: 1, endX: 9, endY: 9 }],
      ['desktop_type_text', { text: 'secret' }], ['desktop_press_keys', { keys: ['ENTER'] }]]) {
      assert.match((await a.call(n, args)).text, /^SCREEN_LOCKED/, n);
    }
    const re = (await a.call('desktop_acquire', { windowRef: g.windowRef })).json;
    assert.deepEqual([re.focused, re.screenLocked], [false, true]);
    assert.match(re.note, /locked/);
    const txt = (await a.call('uia_find_elements', { role: 'text' })).json.elements[0];
    assert.equal((await a.call('uia_read_text', { ref: txt.ref })).json.text, 'hello');
    await fs.unlink(lockFile);
    const back = (await a.call('desktop_acquire', { windowRef: g.windowRef })).json;
    assert.deepEqual([back.focused, back.screenLocked], [true, undefined]);
    assert.equal((await a.call('desktop_screenshot')).isError, false);
    const audit = await fs.readFile(t.auditPath, 'utf8');
    assert.ok(!audit.includes('secret'));
  } finally { await t.stop(); await fs.rm(lockFile, { force: true }); }
});

test('desktopEnv falls back to the GDM Xauthority only when XAUTHORITY is unset', () => {
  assert.equal(desktopEnv({ XAUTHORITY: '/x/auth', DISPLAY: ':0' }).XAUTHORITY, '/x/auth');
  const uid = process.getuid(), gdm = '/run/user/' + uid + '/gdm/Xauthority';
  assert.equal(desktopEnv({ DISPLAY: ':0' }).XAUTHORITY, fsSync.existsSync(gdm) ? gdm : undefined);
});

test('revoking desktop releases the lease and refuses calls', async ctx => {
  const t = await setup(ctx);
  try {
    const a = await session(t.url);
    const g = (await a.call('desktop_list_windows')).json.windows[0].windowRef;
    assert.equal((await a.call('desktop_acquire', { windowRef: g })).isError, false);
    await t.writeConfig({ desktop: false });
    await sleep(3600);
    assert.equal(t.bridge.desktop.lease, null);
    assert.equal((await a.call('uia_dump_tree')).text, 'PERMISSION_DENIED');
    assert.match(await fs.readFile(t.auditPath, 'utf8'), /"desktop.released".*"revoked"/);
  } finally { await t.stop(); }
});

test('idle lease expires and can be taken by another session', async ctx => {
  const t = await setup(ctx, { leaseMs: 300 });
  try {
    const a = await session(t.url), b = await session(t.url);
    const g = (await a.call('desktop_list_windows')).json.windows[0].windowRef;
    await a.call('desktop_acquire', { windowRef: g });
    assert.match((await b.call('desktop_acquire', { windowRef: g })).text, /^BUSY/);
    await sleep(400);
    assert.equal((await b.call('desktop_acquire', { windowRef: g })).isError, false);
    assert.match((await a.call('uia_dump_tree')).text, /^DESKTOP_NOT_ACQUIRED/);
  } finally { await t.stop(); }
});

test('config and local CLI: desktop flag validation and set-desktop', async ctx => {
  const { loadConfig } = require('../src/config.cjs');
  const { modifyWorkspace, listWorkspaces } = require('../src/setup.cjs');
  const base = await mkTempDir('.lb-deskcfg-');
  ctx.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'ws'); await fs.mkdir(root, { mode: 0o700 });
  const cfgDir = path.join(base, 'cfg'); await fs.mkdir(cfgDir, { mode: 0o700 });
  const configPath = path.join(cfgDir, 'workspaces.json'), auditPath = path.join(base, 'audit.jsonl');
  const ws = { id: 'c1', name: 'cfg', root, token: crypto.randomBytes(32).toString('hex'), enabled: true, write: false, shell: false };
  const put = w => fs.writeFile(configPath, JSON.stringify({ version: 1, workspaces: [w] }), { mode: 0o600 });
  await put(ws);
  assert.equal((await loadConfig(configPath))[0].desktop, false);  // old configs without the field stay off
  await put({ ...ws, desktop: 'yes' });
  await assert.rejects(loadConfig(configPath), /desktop flag/);
  await put({ ...ws, desktop: true, publicReadOnly: true, expiresAt: new Date(Date.now() + 60000).toISOString() });
  await assert.rejects(loadConfig(configPath), /read-only/);
  await put(ws);
  const on = await modifyWorkspace('c1', 'set-desktop', true, configPath, auditPath);
  assert.equal(on.desktop, true);
  assert.equal((await listWorkspaces(configPath))[0].desktop, true);
  assert.equal((await fs.stat(configPath)).mode & 0o777, 0o600);
  assert.equal((await modifyWorkspace('c1', 'set-desktop', false, configPath, auditPath)).desktop, false);
  await assert.rejects(modifyWorkspace('c1', 'set-desktop', 'on', configPath, auditPath), /on or off/);
  assert.match(await fs.readFile(auditPath, 'utf8'), /"tool":"set_desktop"/);
});
