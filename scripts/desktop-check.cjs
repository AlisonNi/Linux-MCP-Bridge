#!/usr/bin/env node
'use strict';
// Board acceptance for desktop control (AT-SPI elements + X11 screenshot/mouse/keyboard) through the running LOCAL service.
//   node scripts/desktop-check.cjs [app] [--hold N]   (default app: gedit; after: set-desktop ID on, scripts/lb start, open the app)
//   --hold N: keep the typed Chinese/mixed text on screen N seconds (1-30) and save a screenshot of it (mode 600) before clearing
//   node scripts/desktop-check.cjs --lock-test [app]: lock-screen protection. You lock the board screen (Super+L) when asked,
//     the script checks that screenshots/mouse/keyboard are refused (it never sends ENTER), then you unlock it when asked.
// Writes markers ONLY into an EMPTY visible editable text area (e.g. a new unsaved gedit document) and clears it again.
// The target window is brought to the front; do not touch the board mouse/keyboard while it runs.
// Tokens are read from the local config but never printed.
const fs = require('node:fs');
const { loadConfig, defaultPath } = require('../src/config.cjs');
const { defaultStatusPath } = require('../src/bridge.cjs');
const { defaultAuditPath } = require('../src/audit.cjs');

const argv = process.argv.slice(2);
const lockAt = argv.indexOf('--lock-test');
const lockTest = lockAt >= 0;
if (lockTest) argv.splice(lockAt, 1);
const holdAt = argv.indexOf('--hold');
const hold = holdAt >= 0 ? Math.max(1, Math.min(30, parseInt(argv[holdAt + 1], 10) || 10)) : 0;
if (holdAt >= 0) argv.splice(holdAt, 2);
const app = (argv[0] || 'gedit').toLowerCase();
const shotPath = require('node:path').join(require('node:os').homedir(), 'mcp', 'desktop-check-typed.png');
const configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath();
const statusPath = process.env.LOCALBRIDGE_STATUS_PATH || defaultStatusPath();
const auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath();
let tokens = [], pass = 0, fail = 0;
const mask = s => { s = String(s); for (const t of tokens) s = s.split(t).join('<token>'); return s.slice(0, 300); };
function ok(name, cond, detail = '') { if (cond) pass++; else fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + mask(detail) : '')); }
const H = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
function parse(text) {
  const t = text.trim();
  if (t.startsWith('{')) return JSON.parse(t);
  const data = t.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).pop();
  return JSON.parse(data);
}
async function rpc(url, method, params, sid, id = 1) {
  const r = await fetch(url, { method: 'POST', headers: { ...H, ...(sid ? { 'Mcp-Session-Id': sid } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal: AbortSignal.timeout(20000) });
  const text = await r.text();
  return { status: r.status, sid: r.headers.get('mcp-session-id'), body: r.ok && text ? parse(text) : null };
}
async function open(url) {
  const r = await rpc(url, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'desktop-check', version: '1' } });
  if (r.status !== 200 || !r.sid) return null;
  await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': r.sid }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  return r.sid;
}
async function call(url, sid, name, args) {
  const r = await rpc(url, 'tools/call', { name, arguments: args }, sid, 2);
  const res = r.body?.result;
  const text = (res?.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  const image = (res?.content || []).find(c => c.type === 'image') || null;
  return { isError: !!res?.isError || !!r.body?.error, text: text || JSON.stringify(r.body?.error || ''), image };
}
const close = (url, sid) => fetch(url, { method: 'DELETE', headers: { 'Mcp-Session-Id': sid } }).catch(() => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const J = r => { try { return JSON.parse(r.text); } catch { return null; } };

const screenLocked = async (url, sid) => J(await call(url, sid, 'desktop_list_windows', {}))?.screenLocked;
async function waitLock(url, sid, want, seconds) {
  for (let i = 0; i < seconds; i++) { if (await screenLocked(url, sid) === want) return true; await sleep(1000); }
  return false;
}
// Read-only diagnostics from a second helper instance: which service reports the lock, where the X input focus is.
async function lockDiag(xid) {
  const { DesktopHelper } = require('../src/desktop.cjs');
  const h = new DesktopHelper();
  try { return await h.request('lock_info', { xid: Number(xid) }); } catch (e) { return { error: String(e.message).slice(0, 120) }; } finally { h.stop(); }
}
async function lockCheck(url, a, win) {
  const acq0 = J(await call(url, a, 'desktop_acquire', { windowRef: win.windowRef }));
  ok('unlocked: acquired and focused', acq0?.focused === true && !acq0.screenLocked, JSON.stringify({ focused: acq0?.focused, screenLocked: acq0?.screenLocked }));
  const s0 = await call(url, a, 'desktop_screenshot', {});
  ok('unlocked: screenshot works', !s0.isError, s0.isError ? s0.text : '');
  console.log('     diag (unlocked): ' + JSON.stringify(await lockDiag(acq0?.windowId)));
  const edits = (J(await call(url, a, 'uia_find_elements', { role: 'text', maxResults: 50, showingOnly: true }))?.elements || []).filter(e => (e.states || []).includes('editable'));
  const area = edits[0];
  const before = area ? J(await call(url, a, 'uia_read_text', { ref: area.ref }))?.text : null;
  console.log('     >>> LOCK THE BOARD SCREEN NOW: press Super+L on the board keyboard (waiting up to 90 s) <<<');
  if (!await waitLock(url, a, true, 90)) { ok('screen locked within 90 s', false, 'lock state never became true; nothing was sent'); return; }
  ok('lock detected (desktop_list_windows screenLocked=true)', true);
  await sleep(2000);
  console.log('     diag (locked): ' + JSON.stringify(await lockDiag(acq0?.windowId)));
  for (const [n, args] of [['desktop_screenshot', {}], ['desktop_click', { x: 5, y: 5 }], ['desktop_move', { x: 5, y: 5 }],
    ['desktop_type_text', { text: 'x' }], ['desktop_press_keys', { keys: ['SHIFT'] }]]) {
    const r = await call(url, a, n, args);
    ok('locked: ' + n + ' refused', r.isError && r.text.startsWith('SCREEN_LOCKED'), r.text.slice(0, 50));
  }
  const re = J(await call(url, a, 'desktop_acquire', { windowRef: win.windowRef }));
  ok('locked: acquire does not activate, reports screenLocked', re?.focused === false && re?.screenLocked === true, JSON.stringify({ focused: re?.focused, screenLocked: re?.screenLocked }));
  if (area) {
    const t = J(await call(url, a, 'uia_read_text', { ref: area.ref }));
    ok('locked: element tools still work (read gedit text)', t && t.text === before, t ? JSON.stringify(t.text).slice(0, 40) : 'no result');
  }
  const lw = J(await call(url, a, 'desktop_list_windows', {}));
  ok('locked: no system UI (gnome-shell / lock screen) listed', !(lw?.windows || []).some(x => /gnome-shell/i.test(x.app)));
  console.log('     >>> UNLOCK THE BOARD SCREEN NOW with your password on the board (waiting up to 120 s) <<<');
  if (!await waitLock(url, a, false, 120)) { ok('screen unlocked within 120 s', false); return; }
  ok('unlock detected', true);
  await sleep(1500);
  const back = J(await call(url, a, 'desktop_acquire', { windowRef: win.windowRef }));
  ok('unlocked again: acquire focuses the window', back?.focused === true && !back.screenLocked, JSON.stringify({ focused: back?.focused, screenLocked: back?.screenLocked }));
  const s1 = await call(url, a, 'desktop_screenshot', {});
  ok('unlocked again: screenshot works', !s1.isError, s1.isError ? s1.text : '');
  const rel = await call(url, a, 'desktop_release', {});
  ok('release', J(rel)?.released === true);
}

(async () => {
  const all = await loadConfig(configPath);
  tokens = all.map(w => w.token);
  let status = null; try { status = JSON.parse(fs.readFileSync(statusPath, 'utf8')); } catch {}
  ok('service running', status?.state === 'running', status ? 'version ' + status.version + ', public ' + status.public : 'no status file (scripts/lb start)');
  const w = all.find(x => x.enabled && x.desktop);
  ok('desktop-enabled workspace', !!w, w ? w.name : 'run: scripts/lb set-desktop ID on');
  if (!status || !w) return;
  const url = 'http://127.0.0.1:' + status.port + '/mcp/' + w.token;
  const a = await open(url), b = await open(url);
  ok('two sessions', !!a && !!b);
  if (!a || !b) return;
  try {
    const names = ((await rpc(url, 'tools/list', {}, a, 3)).body?.result?.tools || []).map(t => t.name);
    ok('desktop tools listed', ['desktop_list_windows', 'desktop_acquire', 'uia_dump_tree', 'uia_set_value', 'desktop_screenshot', 'desktop_click',
      'desktop_drag', 'desktop_scroll', 'desktop_type_text', 'desktop_press_keys', 'desktop_wait_window', 'desktop_move'].every(n => names.includes(n)), names.length + ' tools');
    let t0 = Date.now();
    const lw = await call(url, a, 'desktop_list_windows', {});
    const wins = J(lw)?.windows || [];
    ok('list windows', !lw.isError && wins.length > 0, lw.isError ? lw.text : wins.length + ' windows, x11 ' + J(lw).x11 + ', screenLocked ' + J(lw).screenLocked + ', ' + (Date.now() - t0) + ' ms');
    ok('no system UI (gnome-shell) listed', !wins.some(x => /gnome-shell/i.test(x.app)));
    if (J(lw)?.screenLocked === true) { ok('board screen unlocked', false, 'unlock the board screen first, then run again'); return; }
    for (const x of wins) console.log('     window id ' + x.windowId + ' ref ' + x.windowRef + '  ' + x.app + '  pid ' + x.pid + '  "' + x.title + '"' +
      (x.active ? '  (active)' : '') + (x.minimized ? '  (minimized)' : '') + (x.accessible ? '' : '  (not accessible)'));
    const mine = wins.filter(x => x.app.toLowerCase().includes(app) && x.windowRef);
    const win = mine.find(x => x.windowId && !x.minimized) || mine[0];
    ok('target app window', !!win, win ? win.app + ' "' + win.title + '"' : 'open ' + app + ' on the board screen first');
    if (!win) return;
    const acq = await call(url, a, 'desktop_acquire', { windowRef: win.windowRef });
    ok('acquire', !acq.isError, acq.isError ? acq.text : 'board notice shown: ' + J(acq).boardNotified);
    if (lockTest) return await lockCheck(url, a, win);
    ok('acquire resolves X11 window and focuses it', !acq.isError && !!J(acq).windowId && J(acq).focused === true, acq.isError ? '' : JSON.stringify({ windowId: J(acq).windowId, focused: J(acq).focused }));
    const busy = await call(url, b, 'desktop_acquire', { windowRef: win.windowRef });
    ok('second session refused (BUSY)', busy.isError && busy.text.startsWith('BUSY'), busy.text.slice(0, 60));
    t0 = Date.now();
    const dump = await call(url, a, 'uia_dump_tree', { maxDepth: 12, maxNodes: 1000 });
    const nodes = J(dump)?.nodes || [];
    ok('dump tree', !dump.isError && nodes.length > 1, dump.isError ? dump.text : nodes.length + ' nodes, truncated ' + J(dump).truncated + ', ' + (Date.now() - t0) + ' ms');
    t0 = Date.now();
    const vdump = await call(url, a, 'uia_dump_tree', { maxDepth: 12, maxNodes: 1000, showingOnly: true });
    const vnodes = J(vdump)?.nodes || [];
    ok('dump showingOnly', !vdump.isError && vnodes.length > 1 && vnodes.length <= nodes.length, vdump.isError ? vdump.text : vnodes.length + ' nodes, ' + (Date.now() - t0) + ' ms');
    ok('no bogus off-screen bounds', nodes.every(n => !n.bounds || (n.bounds.x > -10000 && n.bounds.y > -10000)));
    const roles = {}; for (const n of nodes) roles[n.role] = (roles[n.role] || 0) + 1;
    console.log('     roles: ' + Object.entries(roles).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([r, c]) => r + '=' + c).join(', '));
    const found = await call(url, a, 'uia_find_elements', { role: 'text', maxResults: 50 });
    const edits = (J(found)?.elements || []).filter(e => (e.states || []).includes('editable') && (e.states || []).includes('showing'));
    ok('editable text area found', !found.isError && edits.length > 0, found.isError ? found.text : edits.length + ' visible editable');
    if (edits.length) {
      const target = edits[0].ref;
      const before = J(await call(url, a, 'uia_read_text', { ref: target }));
      if (before && before.text === '') {
        const marker = 'LocalBridge AT-SPI 验收 ' + new Date().toISOString();
        const set = await call(url, a, 'uia_set_value', { ref: target, value: marker });
        ok('set text', !set.isError, set.isError ? set.text : 'written');
        const back = J(await call(url, a, 'uia_read_text', { ref: target }));
        ok('read back equals', back?.text === marker, back ? JSON.stringify(back.text).slice(0, 80) : 'no result');
        await sleep(1500);
        const clr = await call(url, a, 'uia_set_value', { ref: target, value: '' });
        const after = J(await call(url, a, 'uia_read_text', { ref: target }));
        ok('cleared again', !clr.isError && after?.text === '', clr.isError ? clr.text : 'empty');
        const audit = fs.existsSync(auditPath) ? fs.readFileSync(auditPath, 'utf8') : '';
        ok('marker not in audit', !audit.includes(marker) && audit.includes('"desktop.acquired"'));
      } else ok('empty text area for write test', false, 'text area is not empty; open a NEW empty document (nothing is overwritten)');
    }
    // ---------- X11 screen tools ----------
    t0 = Date.now();
    const shot = await call(url, a, 'desktop_screenshot', { format: 'png' });
    const meta = J(shot);
    let png = null; try { png = Buffer.from(shot.image.data, 'base64'); } catch {}
    const pw = png && png.length > 24 ? png.readUInt32BE(16) : 0, ph = png && png.length > 24 ? png.readUInt32BE(20) : 0;
    ok('screenshot png', !shot.isError && !!png && png.subarray(1, 4).toString() === 'PNG' && pw === meta?.width && ph === meta?.height,
      shot.isError ? shot.text : pw + 'x' + ph + ', ' + png.length + ' bytes, screenBounds ' + JSON.stringify(meta.screenBounds) + ', ' + (Date.now() - t0) + ' ms');
    const jshot = await call(url, a, 'desktop_screenshot', { format: 'jpeg' });
    ok('screenshot jpeg', !jshot.isError && jshot.image?.mimeType === 'image/jpeg', jshot.isError ? jshot.text : Buffer.from(jshot.image.data, 'base64').length + ' bytes');
    const sb = J(jshot)?.screenBounds;
    const fresh = sb ? J(await call(url, a, 'uia_find_elements', { role: 'text', maxResults: 50, showingOnly: true })) : null;
    const area = (fresh?.elements || []).find(e => (e.states || []).includes('editable') && e.bounds);
    ok('text area bounds', !!area, area ? JSON.stringify(area.bounds) : 'no visible editable text with bounds');
    if (sb && area) {
      const bx0 = Math.max(area.bounds.x, sb.x), by0 = Math.max(area.bounds.y, sb.y);
      const bx1 = Math.min(area.bounds.x + area.bounds.width, sb.x + sb.width), by1 = Math.min(area.bounds.y + area.bounds.height, sb.y + sb.height);
      const empty0 = J(await call(url, a, 'uia_read_text', { ref: area.ref }));
      if (bx1 - bx0 < 20 || by1 - by0 < 20) ok('text area visible in screenshot', false, 'intersection too small');
      else if (!empty0 || empty0.text !== '') ok('empty text area for X11 test', false, 'text area is not empty; nothing typed');
      else {
        const px = bx0 - sb.x + Math.min(40, Math.floor((bx1 - bx0) / 2)), py = by0 - sb.y + Math.min(20, Math.floor((by1 - by0) / 2));
        const mv = await call(url, a, 'desktop_move', { x: px, y: py });
        ok('move', !mv.isError, mv.isError ? mv.text : '(' + px + ',' + py + ') in image');
        const ck = await call(url, a, 'desktop_click', { x: px, y: py });
        ok('click text area', !ck.isError, ck.isError ? ck.text : '');
        const marker = 'LB-X11-' + Date.now();
        const read = async () => { await sleep(400); return J(await call(url, a, 'uia_read_text', { ref: area.ref }))?.text; };
        const step = async (name, fn, want) => {
          const r = await fn();
          const errs = [].concat(r).filter(x => x.isError).map(x => x.text);
          const got = await read();
          ok(name, !errs.length && got === want, errs.length ? errs.join('; ') : JSON.stringify(got).slice(0, 70));
          return got;
        };
        t0 = Date.now();
        await step('type_text ascii read back', () => call(url, a, 'desktop_type_text', { text: marker }), marker);
        await step('BACKSPACE alone removes one character', () => call(url, a, 'desktop_press_keys', { keys: ['BACKSPACE'] }), marker.slice(0, -1));
        const keys = async () => [await call(url, a, 'desktop_press_keys', { keys: ['CTRL', 'A'] }), await call(url, a, 'desktop_press_keys', { keys: ['BACKSPACE'] })];
        let got = await step('CTRL+A, BACKSPACE clears (before Chinese)', keys, '');
        if (got !== '') await call(url, a, 'uia_set_value', { ref: area.ref, value: '' });
        await step('type_text chinese read back', () => call(url, a, 'desktop_type_text', { text: '中文输入' }), '中文输入');
        await step('type_text mixed read back', () => call(url, a, 'desktop_type_text', { text: ' ok é✓' }), '中文输入 ok é✓');
        if (hold) {
          const hs = await call(url, a, 'desktop_screenshot', { format: 'png' });
          if (!hs.isError && hs.image) {
            try { fs.unlinkSync(shotPath); } catch {}
            fs.writeFileSync(shotPath, Buffer.from(hs.image.data, 'base64'), { mode: 0o600, flag: 'wx' });
          }
          console.log('     HOLD ' + hold + ' s: look at the HDMI screen now; screenshot ' + (hs.isError ? 'failed: ' + hs.text : 'saved to ' + shotPath));
          await sleep(hold * 1000);
        }
        got = await step('CTRL+A, BACKSPACE clears (after Chinese)', keys, '');
        if (got !== '') await call(url, a, 'uia_set_value', { ref: area.ref, value: '' });
        console.log('     typing section ' + (Date.now() - t0) + ' ms');
        const dr = await call(url, a, 'desktop_drag', { startX: px, startY: py, endX: px + 30, endY: py, durationMs: 300 });
        ok('drag (button released)', !dr.isError, dr.isError ? dr.text : '');
        const s1 = await call(url, a, 'desktop_scroll', { x: px, y: py, ticks: -1 });
        const s2 = await call(url, a, 'desktop_scroll', { x: px, y: py, ticks: 1 });
        ok('scroll down/up', !s1.isError && !s2.isError, s1.isError ? s1.text : s2.isError ? s2.text : '');
        const oob = await call(url, a, 'desktop_click', { x: meta.width + 5, y: 1 });
        ok('click outside screenshot refused', oob.isError && oob.text.startsWith('OUT_OF_BOUNDS'), oob.text.slice(0, 40));
        const bad = await call(url, a, 'desktop_press_keys', { keys: ['CTRL', 'WIN'] });
        ok('unknown key refused', bad.isError);
        const audit = fs.existsSync(auditPath) ? fs.readFileSync(auditPath, 'utf8') : '';
        ok('typed text not in audit', !audit.includes(marker) && !audit.includes('中文输入') && audit.includes('"tool":"desktop_type_text"'));
      }
    }
    // ---------- popover investigation: which nodes become showing after opening each visible "Menu" toggle ----------
    const fullDump = async () => J(await call(url, a, 'uia_dump_tree', { maxDepth: 12, maxNodes: 1000 }))?.nodes || [];
    const showingRefs = list => new Set(list.filter(n => (n.states || []).includes('showing')).map(n => n.ref));
    const toggles = (J(await call(url, a, 'uia_find_elements', { nameContains: 'menu', role: 'toggle button', showingOnly: true }))?.elements || []).slice(0, 2);
    if (!toggles.length) console.log('     (no visible menu toggle found; popover check skipped)');
    let popoverOk = false;
    for (const tg of toggles) {
      const before = showingRefs(await fullDump());
      const inv = await call(url, a, 'uia_invoke', { ref: tg.ref });
      await sleep(800);
      const after = await fullDump();
      const stack = [], fresh = [];
      for (const n of after) {
        while (stack.length && stack[stack.length - 1].depth >= n.depth) stack.pop();
        if ((n.states || []).includes('showing') && !before.has(n.ref)) fresh.push({ n, hiddenAnc: stack.filter(x => !(x.states || []).includes('showing')).map(x => x.role) });
        stack.push(n);
      }
      const vis = new Set((J(await call(url, a, 'uia_dump_tree', { maxDepth: 12, maxNodes: 1000, showingOnly: true }))?.nodes || []).map(n => n.ref));
      const named = fresh.filter(f => f.n.name);
      console.log('     toggle ref ' + tg.ref + ' bounds ' + JSON.stringify(tg.bounds || null) + ': ' + (inv.isError ? inv.text : fresh.length + ' newly showing, ' + fresh.filter(f => vis.has(f.n.ref)).length + ' found by showingOnly, ' + fresh.filter(f => f.hiddenAnc.length).length + ' under hidden ancestors'));
      console.log('       items: ' + named.slice(0, 14).map(f => f.n.role + ':' + JSON.stringify(f.n.name).slice(0, 22)).join(', '));
      if (named.length >= 3 && named.every(f => vis.has(f.n.ref))) popoverOk = true;
      await call(url, a, 'desktop_press_keys', { keys: ['ESC'] });
      await sleep(500);
      const closed = showingRefs(await fullDump());
      ok('ESC closes the menu (toggle ref ' + tg.ref + ')', fresh.every(f => !closed.has(f.n.ref)), fresh.filter(f => closed.has(f.n.ref)).length + ' still showing');
    }
    if (toggles.length) ok('popover items visible with showingOnly', popoverOk, popoverOk ? '' : 'see the toggle lines above');
    const stale = await call(url, a, 'uia_invoke', { ref: 2147483000 });
    ok('unknown ref refused', stale.isError && stale.text.startsWith('STALE_REF'), stale.text.slice(0, 40));
    const rel = await call(url, a, 'desktop_release', {});
    ok('release', J(rel)?.released === true);
    const acqB = await call(url, b, 'desktop_acquire', { windowRef: win.windowRef });
    ok('other session can acquire after release', !acqB.isError, acqB.isError ? acqB.text : '');
    await call(url, b, 'desktop_release', {});
  } finally { await close(url, a); await close(url, b); }
})().catch(e => { fail++; console.log('FAIL unexpected  ' + mask(e.message)); })
  .finally(() => { console.log((fail ? 'DESKTOP_CHECK_FAILED ' : 'DESKTOP_CHECK_OK ') + pass + '/' + (pass + fail)); process.exitCode = fail ? 1 : 0; });
