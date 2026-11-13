'use strict';
// C3-B authorization material, read-only preflight and independent evidence
// review. This tool NEVER creates, starts or stops a unit, never writes a
// config and never sends READY. The three-role real window needs its own
// separate maintenance authorization after this plan and rollback sheet.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const ROOT = path.resolve(__dirname, '..');
const STATE_ROOT = path.join(os.homedir(), '.local/state/localbridge-linux');
const PRODUCTION_UNITS = ['localbridge.service', 'localbridge-tailscaled.service'];
const LAB_PREFIXES = ['lb-realunit-', 'lb-realpair-', 'localbridge-worker-v2-', 'localbridge-controller-v2-', 'localbridge-guard-v2-'];
const SOURCES = ['src/worker-native-worker.cjs', 'src/worker-native-role.cjs', 'src/worker-native-product.cjs',
  'src/worker-native-control.cjs', 'src/worker-submission.cjs', 'src/worker-systemd.cjs',
  'src/ready-transport.cjs', 'src/native/ready-transport.c'];
const BUDGET = Object.freeze([{ phase: 'notify', seconds: 1 }, { phase: 'initial-snapshot', seconds: 6 },
  { phase: 'wait-controller-exit', seconds: 15 }, { phase: 'worker-stop', seconds: 15 },
  { phase: 'final-snapshot', seconds: 6 }, { phase: 'receipt-verification', seconds: 3 },
  { phase: 'margin', seconds: 5 }]);
const LIMIT_SECONDS = 51;

function buildC3BWindowPlan() {
  const total = BUDGET.reduce((sum, item) => sum + item.seconds, 0);
  return Object.freeze({
    milestone: 'C3-B', status: 'plan-only-not-authorized', historicalPlan: true, executionProhibited: true,
    purpose: 'Historical command and rollback inventory only. Complete C3-B is prohibited by current constraints; this is not a candidate execution plan.',
    executionAuthorized: false, deploymentReady: false, persistentUnitsInstalled: false,
    window: { absoluteLimitSeconds: LIMIT_SECONDS, budgetSeconds: total, budget: BUDGET,
      guardUpperBoundSeconds: 60, note: 'The existing business 15s TimeoutStopSec must NOT be extended to host this flow.' },
    units: [
      { role: 'worker', name: 'localbridge-worker-v2-<uuid>.service', type: 'exec', collect: false,
        submitter: 'src/worker-submission.cjs:createNativeWorkerSubmitter' },
      { role: 'controller', name: 'localbridge-controller-v2-<uuid>.service', type: 'exec', collect: false,
        submitter: 'src/worker-native-control.cjs:createNativeControlSubmitter' },
      { role: 'guard', name: 'localbridge-guard-v2-<uuid>.service', type: 'notify', notifyAccess: 'main',
        runtimeMaxSec: 60, collect: false, submitter: 'src/worker-native-control.cjs:createNativeControlSubmitter' }
    ],
    commands: [
      'systemctl --user show <unit> -p LoadState -p ActiveState -p MainPID -p InvocationID -p ControlGroup -p Type -p NotifyAccess',
      'systemd-run --user --no-ask-password --no-block --unit=<worker-unit> --property=Type=exec … <node> src/worker-native-worker.cjs <private-dir>',
      'systemd-run --user --no-ask-password --no-block --unit=<controller-unit> --property=Type=exec … <node> src/worker-native-role.cjs controller <private-dir>',
      'systemd-run --user --no-ask-password --no-block --unit=<guard-unit> --property=Type=notify --property=NotifyAccess=main … <node> src/worker-native-role.cjs guard <private-dir>',
      'systemctl --user --no-block stop <unit>   # ONLY while InvocationID and MainPID still match this generation'
    ],
    ordering: [
      'Record business unit state, boot id, source digests and self-created file inventory first.',
      'Submit ONLY the lab worker, verify its private socket, real control group and original absolute deadline.',
      'Then submit the independent lab controller/guard; neither may auto-start a missing worker.',
      'Run the single original jobId execution, then the maintenance / normal stop / panic / hard controller exit / deadline revocation matrix.'
    ],
    verification: [
      'Real unit/InvocationID/MainPID/ControlGroup plus start timestamps; guard READY accepted by the manager from its own MainPID.',
      'After each stop verify real PIDs and actual cgroup members; an ACK, MainPID=0, receipt or empty string alone is never sufficient.',
      'Confirm the guard itself exited from an outer observer, and that no lab port/socket remains.'
    ],
    failureFreeze: [
      'Freeze new entrances and new runs immediately; handle only the still-verifiable current generation.',
      'Never clean a replacement generation by bare unit name; never kill all node processes of this user.',
      'An unverifiable cleanup stays unverified in private evidence; no automatic public exposure, restart, renewal or replay.'
    ],
    rollback: [
      'Stop only units whose InvocationID and MainPID still match this generation, using one bounded --no-block stop each.',
      'Remove only lab files and temporary registrations created by this run whose digests match the recorded inventory.',
      'Never delete a business unit, Tailscale identity, other jobs or global config; business restoration needs its own authorization.'
    ],
    prerequisites: [
      'A separate complete maintenance authorization naming these commands, isolation scope, absolute window and rollback.',
      'Read-only preflight (--check) green: user manager, no leftover lab units/locks, toolchain, source digests, device headroom.',
      'Private 700 single-project fixture, small synthetic files, original absolute deadline and fresh identity binding.'
    ],
    forbidden: ['scripts/lb start|stop|restart|panic', 'daemon-reload', 'enable/disable', 'linger', 'public/tunnel',
      'business MCP/daemon/QA changes', 'Git operations'],
    requiredAuthorization: 'Historical requirement: one separate complete maintenance authorization. This does not override the current prohibition of complete C3-B; no execution is permitted.'
  });
}
function assessC3BWindow() {
  return Object.freeze({
    evidence: 'c3b-window-feasibility-assessment', assessmentVersion: 2,
    status: 'blocked-by-hard-constraints', reviewOnly: true,
    absoluteLimitSeconds: LIMIT_SECONDS, executionAuthorized: false, deploymentReady: false,
    evidenceTier: '本机', lifecycleEvents: ['WPC-EV-02', 'WPC-EV-04'], evidenceNature: 'static-code-review',
    feasibility: 'unverified',
    finding: 'The historical complete C3-B is prohibited. Both native submitters now pass --collect exactly once (DEV-COLLECT, 2026-11-13), so that code-level gap is closed; a compliant product acceptance and its failure cleanup within 51s remain unverified. Upper budgets are not minimum elapsed times.',
    conflicts: [
      { id: 'unit-collection', kind: 'implementation-gap',
        source: 'src/worker-instances.cjs nameFor/allocate; src/worker-submission.cjs commandArgs; src/worker-native-control.cjs submit',
        effect: 'Names are derived from a random UUID generation using a fixed format, not one shared fixed name. Historically both submitters omitted --collect; since DEV-COLLECT each passes it exactly once. Collection-compatible identity and independent exit evidence for the real three-role combination remain unverified.',
        decisionRequired: 'Review collection-compatible identity and exit evidence without permitting fixed names; keep --collect in both submitters and do not execute a window.' },
      { id: 'complete-c3b-prohibited', kind: 'hard-constraint', source: 'PROJECT_PLAN.md § N8.1 / W6',
        effect: 'The historical complete C3-B remains prohibited even if an ordinary success path could finish within 51s.',
        decisionRequired: 'Keep complete C3-B frozen; any narrower genuine product acceptance must first be independently reviewed against all eight constraints, not merely renamed.' },
      { id: 'one-shot-state', kind: 'authorization-condition', source: 'src/worker-native-product-scope.cjs issueNativeProduct; src/worker-submission.cjs once',
        effect: 'O_EXCL state and original capabilities forbid replay in the same registry after an uncertain attempt.',
        decisionRequired: 'Any future authorized fixture needs a fresh scope, evidence inventory and failure freeze; no retry of the original action.' },
      { id: 'private-mcp-child', kind: 'authorization-condition', source: 'src/worker-product-controller.cjs spawnChild',
        effect: 'The product forks a private loopback MCP child; its port and process exit need independent verification.',
        decisionRequired: 'Keep real execution unauthorized; first specify the private scope and exit evidence.' },
      { id: 'budget-overrun', kind: 'unverified-worst-case-bound',
        source: 'src/worker-native-product-scope.cjs DEFAULT_NATIVE_POLICY; src/worker-native-startup.cjs start; src/worker-terminal.cjs execute/observeClosed',
        effect: 'cleanupMs=60s and observationMs=70s are upper budgets, not mandatory waits; registration <=15s is inside startup <=45s. Success may finish early, but worst-case cleanup within 51s is unverified.',
        decisionRequired: 'Prove the single absolute 51s boundary including failure containment with unchanged constants, or keep the candidate frozen.' },
      { id: 'authorization-scope', kind: 'authorization-condition', source: 'PROJECT_PLAN.md § W6 / N5',
        effect: 'Code capabilities do not authorize real unit operations, public access or rollout.',
        decisionRequired: 'Real operations require a separately reviewed command list, scope, deadline, failure freeze and rollback; this assessment grants none.' }
    ],
    verifiedMechanisms: [
      { id: 'terminal-authority', ordinaryStopRequiresAllowStop: true, nativeTerminalRequiresAllowStop: false,
        source: 'src/worker-systemd.cjs stopTerminal/stop; src/worker-terminal.cjs verifyNativeTerminalAction',
        effect: 'Native terminal stop uses the original execution/permit, READY, stage and generation checks. An acknowledgment is not exit proof; no real stop is authorized.' },
      { id: 'handoff-orchestration', source: 'src/worker-product.cjs handoff; src/worker-product-controller.cjs closeChild/spawnChild; src/worker-product-mcp.cjs finish; src/worker-mcp.cjs maintenanceHandoff',
        effect: 'The experimental owner replacement already invokes service quiesce/detach through the controller and child IPC. Production entry wiring and real product acceptance remain absent.' }
    ],
    decisionsRequired: ['Correct assessment and contract facts without changing the product promises or eight hard constraints.',
      'Review a collection-compatible native adapter design with original identity and permit checks intact.',
      'Reject any candidate without a proven <=51s failure boundary; keep NATIVE incomplete and rollout/P3 frozen.'],
    safeAlternative: 'Review-only engineering and evidence design; lab evidence is not equivalent product acceptance. No execution command is recommended.',
    unchanged: ['production src', 'localbridge.service', 'localbridge-tailscaled.service', 'public access', 'linger', 'deploymentReady']
  });
}
async function runC3BPrecheck({ executeCommand = execute, env = process.env, platform = process.platform,
  nodeExecPath = process.execPath, stateRoot = STATE_ROOT } = {}) {
  const checks = [], snapshot = { productionUnits: {}, sourceDigests: {}, budgetSeconds: BUDGET.reduce((s, x) => s + x.seconds, 0) };
  const add = (name, passed, detail = null) => { checks.push({ name, passed: !!passed, ...(detail === null ? {} : { detail }) }); };
  const command = async (exe, args) => executeCommand(exe, args, { timeout: 10000, maxBuffer: 65536, encoding: 'utf8' });
  const parse = text => Object.fromEntries(String(text || '').trim().split('\n').filter(x => x.includes('=')).map(x => {
    const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)];
  }));
  add('platform-linux', platform === 'linux');
  add('budget-within-absolute-limit', snapshot.budgetSeconds <= LIMIT_SECONDS, snapshot.budgetSeconds + 's <= ' + LIMIT_SECONDS + 's');
  let manager = '';
  try { const r = await command('systemctl', ['--user', 'show']); manager = r.stdout || ''; } catch { manager = ''; }
  add('user-manager-available', /^Version=\S+/m.test(manager));
  const uid = process.getuid?.();
  const runtimeDir = env.XDG_RUNTIME_DIR || '/run/user/' + uid;
  add('user-bus-present', !!env.DBUS_SESSION_BUS_ADDRESS && typeof runtimeDir === 'string' && runtimeDir.startsWith('/run/user/'));
  for (const unit of PRODUCTION_UNITS) {
    let text = '';
    try { const r = await command('systemctl', ['--user', 'show', unit, '-p', 'ActiveState', '-p', 'MainPID']); text = r.stdout || ''; }
    catch (error) { text = error?.stdout || ''; }
    snapshot.productionUnits[unit] = parse(text);
  }
  add('production-units-snapshotted', PRODUCTION_UNITS.every(u => typeof snapshot.productionUnits[u].ActiveState === 'string'));
  let unitList = '';
  try { const r = await command('systemctl', ['--user', 'list-units', '--all', '--no-legend', '--no-pager']); unitList = r.stdout || ''; }
  catch { unitList = ''; }
  const leftovers = unitList.split('\n').map(line => line.trim().split(/\s+/)[0]).filter(name => LAB_PREFIXES.some(p => name.startsWith(p)));
  snapshot.leftoverLabUnits = leftovers;
  add('no-leftover-lab-units', leftovers.length === 0, leftovers.length ? leftovers.join(', ') : 'none');
  let stateEntries = [];
  try { stateEntries = await fs.readdir(stateRoot); } catch { stateEntries = []; }
  const locks = stateEntries.filter(name => name === 'worker-lab' || name.endsWith('.lock') || name.endsWith('.lease'));
  snapshot.leftoverLocks = locks;
  add('no-leftover-state-locks', locks.length === 0, locks.length ? locks.join(', ') : 'none');
  const include = path.resolve(path.dirname(nodeExecPath), '../include/node');
  let toolchain = false;
  try {
    await fs.access('/usr/bin/cc'); await fs.access(path.join(include, 'node_api.h'));
    await fs.access(path.join(ROOT, 'src/native/ready-transport.c'));
    toolchain = true;
  } catch { toolchain = false; }
  add('toolchain-available', toolchain);
  for (const relative of SOURCES) {
    try { snapshot.sourceDigests[relative] = crypto.createHash('sha256').update(await fs.readFile(path.join(ROOT, relative))).digest('hex'); }
    catch { snapshot.sourceDigests[relative] = null; }
  }
  add('source-digests-recorded', Object.values(snapshot.sourceDigests).every(v => /^[a-f0-9]{64}$/.test(v || '')) &&
    Object.keys(snapshot.sourceDigests).length === SOURCES.length);
  let load = null, availableKb = null;
  try { load = Number((await fs.readFile('/proc/loadavg', 'utf8')).trim().split(' ')[0]); } catch { load = null; }
  try {
    const line = (await fs.readFile('/proc/meminfo', 'utf8')).split('\n').find(x => x.startsWith('MemAvailable:'));
    availableKb = line ? Number(line.trim().split(/\s+/)[1]) : null;
  } catch { availableKb = null; }
  snapshot.loadavg1m = load; snapshot.memAvailableKb = availableKb;
  add('device-headroom-available', Number.isFinite(availableKb) && availableKb >= 256 * 1024, availableKb === null ? 'unknown' : availableKb + ' kB');
  return Object.freeze({ evidence: 'c3b-read-only-precheck', ready: checks.every(c => c.passed),
    executionAuthorized: false, deploymentReady: false, checks, snapshot });
}
async function verifyRealUnitEvidence(directory) {
  const checks = [], add = (name, passed, detail = null) => {
    checks.push({ name, passed: !!passed, ...(detail === null ? {} : { detail }) });
  };
  let report = null;
  try { report = JSON.parse(await fs.readFile(path.join(directory, 'report.json'), 'utf8')); }
  catch { return Object.freeze({ directory, kind: 'missing', verified: false, checks: [{ name: 'report-readable', passed: false }] }); }
  const single = report.evidence === 'real-local-systemd-notify-acceptance';
  const pair = report.evidence === 'real-local-systemd-two-unit-cooperation';
  const kind = single ? 'single' : pair ? 'pair' : 'unknown';
  add('recognised-evidence-kind', single || pair, kind);
  add('report-success', report.success === true && /^ISOLATED_REAL_UNIT_(PAIR_)?CHECK_PASSED$/.test(report.code || ''), report.code);
  add('cleanup-verified', report.cleanupVerified === true);
  add('flags-closed', report.deploymentReady === false && report.publicAccess === false &&
    report.lingerChanged === false && report.productionUnitsChanged === false);
  const commands = Array.isArray(report.commands) ? report.commands : [];
  const unitArgs = commands.flatMap(c => (c.args || []).filter(a => a.endsWith('.service') || a.startsWith('--unit=')));
  add('command-whitelist', commands.length > 0 && commands.every(c => ['systemctl', 'systemd-run'].includes(c.exe)) &&
    unitArgs.every(a => /^(--unit=)?lb-real(unit|pair)-/.test(a)), unitArgs.length + ' unit arguments');
  add('no-production-unit-writes', !commands.some(c => (c.args || []).some(a => PRODUCTION_UNITS.includes(a)) &&
    (c.args || []).some(a => ['start', 'stop', 'restart', 'kill', 'daemon-reload', 'enable', 'disable'].includes(a))));
  if (single) {
    let ready = null;
    try { ready = JSON.parse(await fs.readFile(path.join(directory, 'ready.json'), 'utf8')); } catch { ready = null; }
    add('ready-record-consistent', !!ready && ready.sent === true && ready.bytes === 7 &&
      ready.senderPid === report.mainPid && ready.pid === report.mainPid && ready.readyObserved === false);
  }
  if (pair) {
    let controller = null, guard = null;
    try { controller = JSON.parse(await fs.readFile(path.join(directory, 'controller.json'), 'utf8')); } catch { controller = null; }
    try { guard = JSON.parse(await fs.readFile(path.join(directory, 'guard.json'), 'utf8')); } catch { guard = null; }
    add('pair-role-pids-consistent', !!controller && !!guard &&
      controller.pid === report.units?.controller?.mainPid && guard.pid === report.units?.guard?.mainPid);
    add('pair-ready-and-handshake-consistent', !!guard && guard.ready?.sent === true &&
      guard.ready.senderPid === report.units?.guard?.mainPid && guard.ready.bytes === 7 &&
      controller?.order?.join(',') === 'prepare,finish' && guard.handshake?.map(h => h.kind).join(',') === 'prepare,finish' &&
      guard.handshake.every(h => h.executionId === controller?.executionId) &&
      report.handshake?.executionId === controller?.executionId);
  }
  let privateFiles = true;
  try {
    const dir = await fs.stat(directory);
    if ((dir.mode & 0o777) !== 0o700) privateFiles = false;
    for (const name of ['report.json', ...(single ? ['ready.json'] : ['controller.json', 'guard.json'])]) {
      const st = await fs.stat(path.join(directory, name));
      if ((st.mode & 0o777) !== 0o600) privateFiles = false;
    }
  } catch { privateFiles = false; }
  add('evidence-files-private', privateFiles);
  return Object.freeze({ directory, kind, verified: checks.every(c => c.passed), checks });
}
if (require.main === module) {
  const [mode, ...rest] = process.argv.slice(2);
  if (!mode || mode === '--plan') console.log(JSON.stringify(buildC3BWindowPlan(), null, 2));
  else if (mode === '--assess') console.log(JSON.stringify(assessC3BWindow(), null, 2));
  else if (mode === '--check') runC3BPrecheck().then(r => {
    console.log(JSON.stringify(r, null, 2)); if (!r.ready) process.exitCode = 1;
  }).catch(() => { console.error('C3B_PRECHECK_UNAVAILABLE'); process.exitCode = 1; });
  else if (mode === '--verify') {
    if (!rest.length) { console.error('C3B_VERIFY_USAGE: --verify <evidence-dir> [<evidence-dir> …]'); process.exitCode = 2; }
    else Promise.all(rest.map(verifyRealUnitEvidence)).then(results => {
      console.log(JSON.stringify(results, null, 2));
      if (!results.every(r => r.verified)) process.exitCode = 1;
    }).catch(() => { console.error('C3B_VERIFY_UNAVAILABLE'); process.exitCode = 1; });
  } else { console.error('C3B_OPTIONS_REFUSED: use --plan, --assess, --check or --verify <dir> …'); process.exitCode = 2; }
}
module.exports = { buildC3BWindowPlan, assessC3BWindow, runC3BPrecheck, verifyRealUnitEvidence, BUDGET, LIMIT_SECONDS, SOURCES };
