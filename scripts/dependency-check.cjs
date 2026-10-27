'use strict';
// Local-only transient-unit acceptance; CLI uses synthetic units. Fixed managed lifecycle is injected by the separate maintenance runner. No tunnel.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const execute = promisify(execFile);
const ACK = 'I_APPROVE_LOCAL_SYNTHETIC_DEPENDENCY_CHECK';
const fail = code => { throw new Error(code); };
function dependencyPolicy(text) {
  const sections = { Unit: {}, Service: {} }; let section;
  for (const row of text.split('\n')) {
    const line = row.trim(); if (!line || line.startsWith('#')) continue;
    if (/^\[.*\]$/.test(line)) { section = line.slice(1, -1); if (!sections[section]) fail('DEPENDENCY_TEMPLATE_UNVERIFIED'); continue; }
    const index = line.indexOf('=');
    if (!section || index < 1) fail('DEPENDENCY_TEMPLATE_UNVERIFIED');
    const key = line.slice(0, index), value = line.slice(index + 1);
    if (Object.hasOwn(sections[section], key)) fail('DEPENDENCY_TEMPLATE_UNVERIFIED');
    sections[section][key] = value;
  }
  if (Object.keys(sections.Unit).sort().join(',') !== 'After,BindsTo' || Object.keys(sections.Service).join(',') !== 'Restart' ||
      sections.Unit.BindsTo !== 'localbridge-tailscaled.service' || sections.Unit.After !== 'localbridge-tailscaled.service' || sections.Service.Restart !== 'no')
    fail('DEPENDENCY_TEMPLATE_UNVERIFIED');
  return { restart: 'no' };
}
function cgroupLocations(mountinfo, group) {
  if (typeof group !== 'string' || !group.startsWith('/') || path.posix.normalize(group) !== group) fail('DEPENDENCY_CGROUP_UNVERIFIED');
  const decode = value => value.replace(/\\([0-7]{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
  const locations = [];
  for (const line of mountinfo.trim().split('\n')) {
    const [head, tail] = line.split(' - '); if (!tail) continue;
    const fields = head.split(' '), info = tail.split(' ');
    if (info[0] !== 'cgroup2' && !(info[0] === 'cgroup' && (info[2] || '').split(',').includes('name=systemd'))) continue;
    const root = decode(fields[3]), mount = decode(fields[4]);
    if (root !== '/' && group !== root && !group.startsWith(root + '/')) continue;
    locations.push({ mount, directory: path.join(mount, path.posix.relative(root, group)) });
  }
  if (!locations.length) fail('DEPENDENCY_CGROUP_UNVERIFIED');
  return locations;
}
async function cgroupEmpty(group) {
  const locations = cgroupLocations(await fs.readFile('/proc/self/mountinfo', 'utf8'), group);
  for (const location of locations) {
    // A missing unit directory counts as removed only inside an identified, still-mounted hierarchy.
    await fs.access(path.join(location.mount, 'cgroup.procs'));
    const pending = [location.directory]; let seen = 0;
    while (pending.length) {
      if (++seen > 256) fail('DEPENDENCY_CGROUP_UNVERIFIED');
      const current = pending.pop(); let entries;
      try {
        if ((await fs.readFile(path.join(current, 'cgroup.procs'), 'utf8')).trim()) return false;
        entries = await fs.readdir(current, { withFileTypes: true });
      } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      for (const entry of entries) if (entry.isDirectory()) pending.push(path.join(current, entry.name));
    }
  }
  return true;
}
async function runDependencyCheck({ ack, executeCommand = execute, managedLifecycle = null } = {}) {
  const report = { evidence: 'real-local-systemd-and-loopback-mcp', success: false, publicAccess: false, checks: [],
    deadlineEvidence: 'separate-controller-regression-test', productionUnitsChanged: false };
  if (ack !== ACK) return { ...report, code: 'DEPENDENCY_CONFIRMATION_REQUIRED' };
  if (managedLifecycle && managedLifecycle.unit !== 'localbridge-tailscaled.service')
    return { ...report, code: 'DEPENDENCY_MANAGED_TARGET_INVALID' };
  if (managedLifecycle) { report.evidence = 'managed-dependency-and-loopback-mcp'; report.productionUnitsChanged = false; report.realDaemonMayBeInterrupted = true; }
  const id = crypto.randomUUID(), root = path.resolve(__dirname, '..'), base = path.join(os.homedir(), '.local/state/localbridge-linux/dependency-check-' + id);
  const dependency = managedLifecycle?.unit || 'lb-dependency-' + id + '.service', mcp = 'lb-mcp-' + id + '.service';
  const created = new Map(), attempted = new Set(); let config, transport, client, fixtureCreated = false, baseIdentity, port;
  const check = (name, passed) => { report.checks.push({ name, passed: !!passed }); if (!passed) fail('DEPENDENCY_CHECK_FAILED'); };
  const command = async (exe, args) => executeCommand(exe, args, { timeout: 10000, maxBuffer: 16384, encoding: 'utf8' });
  const props = async unit => {
    let stdout;
    try { ({ stdout } = await command('systemctl', ['--user', 'show', unit, '-p', 'LoadState', '-p', 'ActiveState', '-p', 'MainPID', '-p', 'InvocationID', '-p', 'ControlGroup', '-p', 'Restart'])); }
    catch (error) {
      if (error.code !== 1 || typeof error.stdout !== 'string' || !error.stdout.split('\n').includes('LoadState=not-found'))
        fail('DEPENDENCY_UNIT_STATE_UNAVAILABLE');
      stdout = error.stdout;
    }
    const state = Object.fromEntries(stdout.trim().split('\n').filter(x => x.includes('=')).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
    if (state.LoadState === 'not-found') return null;
    if (typeof state.ActiveState !== 'string' || !/^\d+$/.test(state.MainPID || '')) fail('DEPENDENCY_UNIT_STATE_UNAVAILABLE');
    return state;
  };
  const inactive = s => s === null || ['inactive', 'failed'].includes(s.ActiveState) && s.MainPID === '0';
  const wait = async predicate => { const end = Date.now() + 10000; while (Date.now() < end) { if (await predicate()) return true; await delay(50); } return false; };
  const groupEmpty = cgroupEmpty;
  const closed = async p => {
    try { await fetch('http://127.0.0.1:' + p + '/healthz', { signal: AbortSignal.timeout(1000), redirect: 'error' }); return false; }
    catch { return true; }
  };
  const stopOwned = async unit => {
    const before = created.get(unit), current = await props(unit);
    if (inactive(current)) return;
    if (!before || before.InvocationID !== current.InvocationID || before.MainPID !== current.MainPID) fail('DEPENDENCY_UNIT_OWNER_CHANGED');
    await command('systemctl', ['--user', 'stop', unit]);
  };
  const launch = async (unit, mode, bindings = []) => {
    const prior = await props(unit);
    if (!inactive(prior) || prior && !created.has(unit)) fail('DEPENDENCY_UNIT_ALREADY_ACTIVE');
    if (prior && !await wait(async () => await props(unit) === null)) fail('DEPENDENCY_UNIT_GC_PENDING');
    attempted.add(unit);
    await command('systemd-run', ['--user', '--quiet', '--collect', '--unit=' + unit,
      '--property=RuntimeMaxSec=120', '--property=TimeoutStopSec=10', '--property=KillMode=control-group',
      '--property=Restart=no', '--property=UMask=0077', '--property=Nice=10', ...bindings,
      process.execPath, path.join(root, 'test/fixtures/dependency-service.cjs'), mode, base]);
    const state = await props(unit);
    if (!state || state.ActiveState !== 'active' || !/^[a-f0-9]{32}$/.test(state.InvocationID || '') || Number(state.MainPID) <= 0)
      fail('DEPENDENCY_START_UNVERIFIED');
    created.set(unit, state); return state;
  };
  const connect = async () => {
    check('loopback-status-ready', await wait(async () => {
      try { const s = JSON.parse(await fs.readFile(path.join(base, 'status.json'))); port = s.port; return s.state === 'running' && s.public === false && s.tunnel.state === 'off' && Number.isInteger(port) && port > 0; }
      catch { return false; }
    }));
    client = new Client({ name: 'local-dependency-acceptance', version: '1' });
    transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp/${config.workspaces[0].token}`),
      { fetch: (url, init) => fetch(url, { ...init, redirect: 'error' }) });
    await client.connect(transport, { timeout: 3000 });
    const call = async (name, args = {}) => {
      const value = await client.callTool({ name, arguments: args }, undefined, { timeout: 3000 });
      if (value.isError || !value.structuredContent) fail('DEPENDENCY_MCP_TOOL_FAILED');
      return value.structuredContent;
    };
    const info = await call('connection_info'), workspace = await call('workspace_info'), file = await call('read_file', { path: 'hello.txt' });
    check('readonly-scope', workspace.write === false && workspace.commands === false && workspace.shell === false && workspace.desktop === false && info.commandMode === 'disabled');
    check('synthetic-content', file.content === 'Local-only dependency acceptance\n中文 🛠️\n');
    await transport.terminateSession().catch(() => {}); await client.close(); transport = client = null;
    if (managedLifecycle) check('source-identity-present', /^sha256:[a-f0-9]{64}$/.test(info.buildInfo?.sourceId || ''));
    return { runtimeInstanceId: info.runtimeInstanceId, sourceId: info.buildInfo?.sourceId, version: file.version, content: file.content };
  };
  try {
    dependencyPolicy(await fs.readFile(path.join(root, 'docs/examples/systemd/localbridge-funnel-dependency.conf.example'), 'utf8'));
    await fs.mkdir(base, { mode: 0o700 }); fixtureCreated = true;
    const st = await fs.lstat(base); baseIdentity = { ino: st.ino, dev: st.dev };
    await fs.mkdir(path.join(base, 'project'), { mode: 0o700 });
    config = { version: 2, workspaces: [{ id, name: 'Local synthetic dependency acceptance', root: path.join(base, 'project'), token: crypto.randomBytes(32).toString('hex'), enabled: true, write: false, commands: false, shell: false, desktop: false }] };
    await fs.writeFile(path.join(base, 'config.json'), JSON.stringify(config), { mode: 0o600 });
    await fs.writeFile(path.join(base, 'project/hello.txt'), 'Local-only dependency acceptance\n中文 🛠️\n', { mode: 0o600 });
    if (managedLifecycle) await managedLifecycle.bind(); else await launch(dependency, 'idle');
    const first = await launch(mcp, 'mcp', ['--property=BindsTo=' + dependency, '--property=After=' + dependency]);
    const initial = await connect(), oldPort = port;
    report.mcpSnapshots = [{ phase: 'before', runtimeInstanceId: initial.runtimeInstanceId, sourceId: initial.sourceId, fileVersion: initial.version }];
    check('restart-policy-manual', first.Restart === 'no');
    if (managedLifecycle) await managedLifecycle.stop(); else await stopOwned(dependency);
    check('dependency-stop-closes-mcp', await wait(async () => inactive(await props(mcp)) && await closed(oldPort)));
    check('dependent-cgroup-empty', await groupEmpty(first.ControlGroup));
    if (managedLifecycle) await managedLifecycle.restore(); else await launch(dependency, 'idle');
    // Observe beyond one normal dispatch cycle; Restart=no and no reverse start dependency.
    await delay(500);
    check('dependency-recovery-does-not-start-mcp', inactive(await props(mcp)) && await closed(oldPort));
    await fs.unlink(path.join(base, 'status.json'));
    await launch(mcp, 'mcp', ['--property=BindsTo=' + dependency, '--property=After=' + dependency]);
    const restarted = await connect();
    report.mcpSnapshots.push({ phase: 'after', runtimeInstanceId: restarted.runtimeInstanceId, sourceId: restarted.sourceId, fileVersion: restarted.version });
    check('explicit-mcp-start-new-runtime-same-file', restarted.runtimeInstanceId !== initial.runtimeInstanceId && restarted.version === initial.version && restarted.content === initial.content && (!managedLifecycle || restarted.sourceId === initial.sourceId));
    report.success = true; report.code = 'LOCAL_DEPENDENCY_CHECK_PASSED';
  } catch (error) {
    report.code = /^DEPENDENCY_[A-Z_]+$/.test(error.message || '') ? error.message : 'DEPENDENCY_ACCEPTANCE_UNAVAILABLE';
    report.failureCode = report.code;
  } finally {
    await transport?.terminateSession().catch(() => {}); await client?.close().catch(() => {});
    let cleanup = true;
    for (const unit of (managedLifecycle ? [mcp] : [mcp, dependency]).filter(unit => attempted.has(unit))) {
      try {
        await stopOwned(unit);
        const state = created.get(unit);
        if (!inactive(await props(unit)) || state && !await groupEmpty(state.ControlGroup)) cleanup = false;
      } catch { cleanup = false; }
    }
    if (managedLifecycle) {
      try { report.managedDaemon = await managedLifecycle.finish(); }
      catch {
        report.success = false; report.code = 'DEPENDENCY_MANAGED_RECOVERY_UNVERIFIED';
        report.managedDaemon = await managedLifecycle.status().catch(() => ({ parentState: 'unknown' }));
        if (report.managedDaemon.maintenanceLockReleased !== true) cleanup = false;
      }
    }
    if (port && !await closed(port)) cleanup = false;
    report.fixtureRemoved = false;
    if (fixtureCreated && cleanup) {
      try {
        const st = await fs.lstat(base);
        if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() ||
            st.ino !== baseIdentity.ino || st.dev !== baseIdentity.dev) fail('DEPENDENCY_FIXTURE_CHANGED');
        await fs.rm(base, { recursive: true }); report.fixtureRemoved = true;
      } catch { cleanup = false; }
    }
    report.cleanupVerified = cleanup;
    if (fixtureCreated && !report.fixtureRemoved) report.fixtureDirectory = base;
    if (!cleanup) { report.success = false; report.code = 'DEPENDENCY_CLEANUP_UNVERIFIED'; }
  }
  return report;
}
if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Local synthetic transient-unit dependency acceptance; never uses the real daemon or public routes.');
    console.log('--run requires LOCALBRIDGE_DEPENDENCY_ACK=' + ACK);
  } else if (process.argv.length !== 3 || process.argv[2] !== '--run') {
    console.error('DEPENDENCY_OPTIONS_REFUSED: use --help.'); process.exitCode = 2;
  } else runDependencyCheck({ ack: process.env.LOCALBRIDGE_DEPENDENCY_ACK }).then(r => {
    console.log(JSON.stringify(r, null, 2)); if (!r.success) process.exitCode = 1;
  }).catch(() => { console.error('DEPENDENCY_ACCEPTANCE_FAILED'); process.exitCode = 1; });
}
module.exports = { runDependencyCheck, dependencyPolicy, cgroupLocations, cgroupEmpty, ACK };
