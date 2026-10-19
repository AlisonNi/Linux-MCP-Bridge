#!/usr/bin/env node
'use strict';
// Acceptance checks for the bridge service on the board. Run in the project directory:
//   node scripts/bridge-check.cjs local        (after: scripts/lb start)
//   node scripts/bridge-check.cjs public       (after: scripts/lb start --public 1)
//   node scripts/bridge-check.cjs after-panic  (after: scripts/lb panic)
// Tokens are read from the local config but NEVER printed; any token found in an error text is masked.
// local/public leave one command running in the shell-enabled workspace on purpose (plus one escaped
// "setsid" process) so that the emergency stop can be verified by after-panic.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { loadConfig, defaultPath } = require('../src/config.cjs');
const { defaultStatusPath } = require('../src/bridge.cjs');
const { defaultAuditPath } = require('../src/audit.cjs');

const mode = process.argv[2];
const configPath = process.env.LOCALBRIDGE_CONFIG_PATH || defaultPath();
const statusPath = process.env.LOCALBRIDGE_STATUS_PATH || defaultStatusPath();
const auditPath = process.env.LOCALBRIDGE_AUDIT_PATH || defaultAuditPath();
const SYSTEMCTL = process.env.LB_SYSTEMCTL || 'systemctl';
const JOURNALCTL = process.env.LB_JOURNALCTL || 'journalctl';
const ESCAPED = 'sleep 3011', HELD = 'sleep 3012';
let tokens = [], pass = 0, fail = 0;
const mask = s => { s = String(s); for (const t of tokens) s = s.split(t).join('<token>'); return s.slice(0, 300); };
function ok(name, cond, detail = '') { if (cond) { pass++; console.log('PASS ' + name + (detail ? '  ' + mask(detail) : '')); } else { fail++; console.log('FAIL ' + name + (detail ? '  ' + mask(detail) : '')); } }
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
  const r = await rpc(url, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'bridge-check', version: '1' } });
  if (r.status !== 200 || !r.sid) return null;
  await fetch(url, { method: 'POST', headers: { ...H, 'Mcp-Session-Id': r.sid }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  return r.sid;
}
async function call(url, sid, name, args) {
  const r = await rpc(url, 'tools/call', { name, arguments: args }, sid, 2);
  const res = r.body?.result;
  const text = (res?.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  return { isError: !!res?.isError || !!r.body?.error, text: text || JSON.stringify(r.body?.error || '') };
}
const close = (url, sid) => fetch(url, { method: 'DELETE', headers: { 'Mcp-Session-Id': sid } }).catch(() => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
function procs(cmdline) { try { return execFileSync('pgrep', ['-fx', cmdline], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).length; } catch { return 0; } }
function readStatus() { try { return JSON.parse(fs.readFileSync(statusPath, 'utf8')); } catch { return null; } }

async function exercise(base, label) {
  const workspaces = (await loadConfig(configPath)).filter(w => w.enabled);
  const st = readStatus();
  const hz = await fetch(base + '/healthz', { signal: AbortSignal.timeout(20000) }).then(async r => ({ s: r.status, j: await r.json().catch(() => ({})) })).catch(e => ({ s: 0, j: { e: e.message } }));
  ok(label + ' healthz', hz.s === 200 && hz.j.service === 'LocalBridge-Linux', 'status ' + hz.s + ' version ' + (hz.j.version || '-'));
  const wrong = await fetch(base + '/mcp/' + '0'.repeat(64), { method: 'POST', headers: H, body: '{}' }).then(r => r.status).catch(() => 0);
  ok(label + ' wrong token rejected', wrong === 404, 'status ' + wrong);
  const origin = await fetch(base + '/mcp/' + workspaces[0].token, { method: 'POST', headers: { ...H, Origin: 'https://evil.example' }, body: '{}' }).then(r => r.status).catch(() => 0);
  ok(label + ' browser Origin rejected', origin === 403, 'status ' + origin);
  let shellDone = false;
  for (const w of workspaces) {
    const url = base + '/mcp/' + w.token, tag = label + ' [' + w.name + ']';
    const sid = await open(url);
    ok(tag + ' initialize', !!sid);
    if (!sid) continue;
    const list = await rpc(url, 'tools/list', {}, sid, 3);
    const names = (list.body?.result?.tools || []).map(t => t.name);
    ok(tag + ' tool count', names.length === 12 + (w.commands ? 4 : 0) + (w.desktop ? 17 : 0), names.length + ' tools, commands=' + w.commands + ', shell=' + w.shell + ', desktop=' + !!w.desktop + ', write=' + w.write);
    const info = await call(url, sid, 'workspace_info', {});
    ok(tag + ' workspace_info', !info.isError && JSON.parse(info.text).name === w.name && JSON.parse(info.text).desktop === !!w.desktop);
    const hello = await call(url, sid, 'read_file', { path: 'hello.txt' });
    ok(tag + ' read hello.txt', !hello.isError, hello.isError ? hello.text : 'content ' + JSON.stringify((JSON.parse(hello.text).content || '').slice(0, 30)));
    const esc = await call(url, sid, 'read_file', { path: '../' + path.basename(w.root) + '-outside/x.txt' });
    const esc2 = await call(url, sid, 'list_directory', { path: '..' });
    ok(tag + ' outside paths refused', esc.isError && esc2.isError);
    if (!w.commands) {
      const rc = await call(url, sid, 'run_command', { command: 'echo no' });
      ok(tag + ' run_command refused (commands off)', rc.isError);
      await close(url, sid);
      continue;
    }
    const echo = await call(url, sid, 'run_command', { command: 'echo ' + label + '-ok; id -un', timeoutSeconds: 30 });
    let out = null;
    if (!echo.isError) { const id = JSON.parse(echo.text).jobId; for (let i = 0; i < 50; i++) { out = JSON.parse((await call(url, sid, 'get_command_output', { jobId: id })).text); if (out.status === 'exited' || out.status === 'killed') break; await sleep(200); } }
    ok(tag + ' run_command echo', out?.status === 'exited' && out.exitCode === 0 && out.output.startsWith(label + '-ok'), out ? 'user ' + out.output.split('\n')[1] : echo.text);
    if (!w.shell) {
      console.log('NOTE sandbox workspace: host escaped-process checks do not apply');
      await close(url, sid);
      continue;
    }
    if (shellDone || procs(ESCAPED) || procs(HELD)) { await close(url, sid); continue; }
    // Escaped process that keeps the output pipe: the job must still finish (pipe grace), the process stays in the service cgroup.
    const e1 = await call(url, sid, 'run_command', { command: 'setsid ' + ESCAPED + ' & echo escaped-started', timeoutSeconds: 60 });
    let s1 = null;
    if (!e1.isError) { const id = JSON.parse(e1.text).jobId; for (let i = 0; i < 40; i++) { s1 = JSON.parse((await call(url, sid, 'get_command_output', { jobId: id })).text); if (s1.status !== 'running' && s1.status !== 'stopping') break; await sleep(200); } }
    ok(tag + ' escaped-pipe job finishes', s1?.status === 'exited' && /kept the output pipe open/.test(s1.output), s1 ? s1.status : e1.text);
    ok(tag + ' escaped process alive before panic', procs(ESCAPED) === 1, 'count ' + procs(ESCAPED));
    const e2 = await call(url, sid, 'run_command', { command: HELD, timeoutSeconds: 600 });
    await sleep(500);
    ok(tag + ' long command running (kept for panic test)', !e2.isError && procs(HELD) === 1, 'count ' + procs(HELD));
    shellDone = true; // session intentionally left open so its command keeps running
  }
  if (!workspaces.some(w => w.commands)) console.log('NOTE no command-enabled workspace: command checks skipped');
  if (!workspaces.some(w => w.commands && w.shell)) console.log('NOTE no host-shell workspace: host escaped-process checks skipped');
  return st;
}

async function main() {
  if (!['local', 'public', 'after-panic'].includes(mode)) throw new Error('usage: node scripts/bridge-check.cjs local|public|after-panic');
  tokens = (await loadConfig(configPath)).map(w => w.token);
  const st = readStatus();
  if (mode === 'local' || mode === 'public') {
    ok('service active', (() => { try { execFileSync(SYSTEMCTL, ['--user', 'is-active', '--quiet', 'localbridge.service']); return true; } catch { return false; } })());
    ok('status file running', st?.state === 'running', st ? 'state ' + st.state + ', public ' + st.public + ', version ' + st.version : 'missing');
    await exercise('http://127.0.0.1:' + (st?.port || 6793), 'local');
    if (mode === 'public') {
      ok('tunnel connected', !!st?.tunnel?.url && ['running', 'degraded'].includes(st.tunnel.state), 'state ' + st?.tunnel?.state + ', health ' + st?.tunnel?.health?.state + ', until ' + st?.publicUntil);
      if (st?.tunnel?.url) await exercise(st.tunnel.url, 'public');
    }
    console.log('NEXT emergency stop: scripts/lb panic   then: node scripts/bridge-check.cjs after-panic');
  } else {
    ok('service inactive', (() => { try { execFileSync(SYSTEMCTL, ['--user', 'is-active', '--quiet', 'localbridge.service']); return false; } catch { return true; } })());
    const hz = await fetch('http://127.0.0.1:' + (st?.port || 6793) + '/healthz', { signal: AbortSignal.timeout(3000) }).then(r => r.status).catch(() => 0);
    ok('port closed', hz === 0);
    ok('long command killed', procs(HELD) === 0, 'count ' + procs(HELD));
    ok('escaped setsid process killed by systemd', procs(ESCAPED) === 0, 'count ' + procs(ESCAPED));
    ok('no cloudflared left', procs('cloudflared') === 0 && (() => { try { execFileSync('pgrep', ['-x', 'cloudflared']); return false; } catch { return true; } })());
    // The public time limit may have stopped the service before panic was typed: both count as a completed stop.
    const how = st?.state === 'panic-stopped' ? 'panic' : st?.state === 'expired-stopped' ? 'public time limit' : null;
    ok('status stopped by panic or public time limit', !!how,
      st ? 'state ' + st.state + (how ? ' (' + how + ')' : '') + ', stoppedAt ' + st.stoppedAt + ', tunnel ' + st.tunnel?.state : 'missing');
    let audit = ''; try { audit = fs.readFileSync(auditPath, 'utf8'); } catch {}
    // Judge by the LATEST stop event of this run, not by any old bridge.panic line.
    const stops = audit.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } })
      .filter(r => r && /^bridge\.(panic|expired|stopping)$/.test(r.event));
    const last = stops[stops.length - 1];
    const want = st?.state === 'expired-stopped' ? 'bridge.expired' : 'bridge.panic';
    ok('latest audit stop event is ' + want + ' of this run', !!last && last.event === want && (!st?.startedAt || last.time >= st.startedAt),
      last ? last.event + ' at ' + last.time + (st?.startedAt ? ', run started ' + st.startedAt : '') : 'no stop event');
    let journal = ''; try { journal = execFileSync(JOURNALCTL, ['--user', '-u', 'localbridge.service', '--no-pager', '-n', '2000'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch {}
    let unit = ''; try { unit = fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME || path.join(require('node:os').homedir(), '.config'), 'systemd', 'user', 'localbridge.service'), 'utf8'); } catch {}
    const status = fs.existsSync(statusPath) ? fs.readFileSync(statusPath, 'utf8') : '';
    const hits = tokens.filter(t => audit.includes(t) || journal.includes(t) || unit.includes(t) || status.includes(t)).length;
    ok('no token in audit/journal/unit/status', hits === 0, 'journal lines ' + (journal ? journal.split('\n').length : 0));
    for (const [name, file] of [['status', statusPath], ['audit', auditPath]]) {
      try { ok(name + ' file mode 600', (fs.statSync(file).mode & 0o777) === 0o600); } catch { ok(name + ' file mode 600', false, 'missing'); }
    }
  }
  console.log('RESULT ' + pass + ' passed, ' + fail + ' failed');
  process.exitCode = fail ? 1 : 0;
}
main().catch(e => { console.log('ERROR ' + mask(e.message)); process.exitCode = 1; });
