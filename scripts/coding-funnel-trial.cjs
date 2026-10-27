'use strict';
// Bounded single-project Funnel acceptance. --check only prepares a plan.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { constants } = require('node:fs');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Funnel } = require('../src/funnel.cjs');
const { sourceSnapshot } = require('../src/build-info.cjs');
const { assertPublicReady } = require('../src/public.cjs');
const { inspectBaseline, digest } = require('./managed-dependency-check.cjs');
const { healthUrl } = require('./funnel-health-check.cjs');
const { trialDeadline } = require('./funnel-trial.cjs');
const { runLocalCodingTrial, checkRoot, ACK: LOCAL_ACK } = require('./coding-trial.cjs');
const { createCodingControl, DEFAULT_STATE } = require('./coding-control.cjs');
const execute = promisify(execFile);
const ACK = 'I_APPROVE_ONE_BOUNDED_PROJECT_CODING_FUNNEL';
const DAEMON = 'localbridge-tailscaled.service';
const fail = code => { throw new Error(code); };
const unitPattern = /^lb-coding-[a-f0-9-]{36}\.service$/;

async function codingReview({ root, settings, capture = inspectBaseline } = {}) {
  healthUrl(settings.expectedOrigin);
  root = await checkRoot(root, DEFAULT_STATE);
  await assertPublicReady({ workspaceRoot: root });
  const st = await fs.lstat(root), files = {};
  for (const name of ['coding-trial.cjs', 'coding-control.cjs', 'coding-funnel-trial.cjs', 'coding-session.cjs', 'lb'])
    files[name] = crypto.createHash('sha256').update(await fs.readFile(path.join(__dirname, name))).digest('hex');
  return { baseline: await capture(settings), project: { root, dev: st.dev, ino: st.ino, mode: st.mode },
    sources: { ...sourceSnapshot(path.resolve(__dirname, '..')), files } };
}
function buildCodingPlan({ root, settings, until, reviewDigest, now = Date.now(), id = crypto.randomUUID() } = {}) {
  if (typeof until !== 'string') fail('CODING_FUNNEL_PLAN_INVALID');
  const deadline = trialDeadline(until, 1800000, now);
  if (deadline - now <= 60000 || !/^[a-f0-9]{64}$/.test(reviewDigest || '') || !/^[a-f0-9-]{36}$/.test(id))
    fail('CODING_FUNNEL_PLAN_INVALID');
  for (const value of [root, settings.executable, settings.socketPath])
    if (typeof value !== 'string' || !path.isAbsolute(value) || /[\x00-\x1f\x7f]/.test(value)) fail('CODING_FUNNEL_PLAN_INVALID');
  healthUrl(settings.expectedOrigin);
  const unitName = 'lb-coding-' + id + '.service';
  const properties = { BindsTo: DAEMON, After: DAEMON, RuntimeMaxSec: String(Math.floor((deadline - now) / 1000)),
    TimeoutStopSec: '30', KillMode: 'control-group', Restart: 'no', UMask: '0077', Nice: '10' };
  return { command: 'systemd-run', unitName, until, properties,
    args: ['--user', '--wait', '--collect', '--pipe', '--unit=' + unitName,
      ...Object.entries(properties).map(([key, value]) => '--property=' + key + '=' + value),
      '--setenv=NODE_USE_ENV_PROXY=1', '--setenv=NODE_TLS_REJECT_UNAUTHORIZED=1',
      '--setenv=LB_TAILSCALE=' + settings.executable, '--setenv=LB_TAILSCALE_SOCKET=' + settings.socketPath,
      '--setenv=LOCALBRIDGE_CODING_UNIT=' + unitName, '--setenv=LOCALBRIDGE_CODING_FUNNEL_ACK=' + ACK,
      process.execPath, __filename, '--run', '--root', root, '--origin', settings.expectedOrigin,
      '--until', until, '--expect-review', reviewDigest] };
}
async function checkCodingFunnel({ root, settings, until, capture = inspectBaseline } = {}) {
  const report = { publicAccess: false, changesApplied: false, authorizationGranted: false, ready: false };
  try {
    if (typeof until !== 'string') fail('CODING_FUNNEL_PLAN_INVALID');
    trialDeadline(until, 1800000);
    const first = await codingReview({ root, settings, capture }), current = await codingReview({ root, settings, capture });
    if (digest(first) !== digest(current)) fail('CODING_FUNNEL_BASELINE_CHANGED');
    report.reviewDigest = digest(current);
    report.plan = buildCodingPlan({ root: current.project.root, settings, until, reviewDigest: report.reviewDigest });
    report.ready = true; report.code = 'CODING_FUNNEL_READY_FOR_REVIEW';
  } catch (e) { report.code = safeCode(e); }
  return report;
}
function safeCode(e) {
  const code = String(e?.message || '').split(':', 1)[0];
  return /^(CODING|DEPENDENCY|FUNNEL|TRIAL|PUBLIC)_[A-Z_]+$/.test(code) ? code : 'CODING_FUNNEL_UNAVAILABLE';
}
async function unitState(name) {
  if (name !== DAEMON && !unitPattern.test(name || '')) fail('CODING_FUNNEL_UNIT_INVALID');
  const result = await execute('systemctl', ['--user', 'show', name, '-p', 'MainPID', '-p', 'ActiveState', '-p', 'InvocationID',
    '-p', 'Transient', '-p', 'BindsTo', '-p', 'After', '-p', 'Restart', '-p', 'KillMode', '-p', 'RuntimeMaxUSec'],
  { timeout: 5000, maxBuffer: 8192, encoding: 'utf8' });
  return Object.fromEntries(result.stdout.trim().split('\n').map(line => { const at = line.indexOf('='); return [line.slice(0, at), line.slice(at + 1)]; }));
}
function runtimeSeconds(text) {
  if (typeof text !== 'string' || !/^(?:\d+(?:\.\d+)?(?:h|min|s|ms|us)\s*)+$/.test(text)) return NaN;
  const scales = { h: 3600, min: 60, s: 1, ms: 0.001, us: 0.000001 };
  return [...text.matchAll(/(\d+(?:\.\d+)?)(h|min|ms|us|s)/g)].reduce((sum, m) => sum + Number(m[1]) * scales[m[2]], 0);
}
async function verifyOwnUnit(unitName, readUnit = unitState) {
  if (!unitPattern.test(unitName || '')) fail('CODING_FUNNEL_UNIT_INVALID');
  const s = await readUnit(unitName), seconds = runtimeSeconds(s.RuntimeMaxUSec);
  if (s.MainPID !== String(process.pid) || s.ActiveState !== 'active' || s.Transient !== 'yes' ||
      !/^[a-f0-9]{32}$/.test(s.InvocationID || '') || !s.BindsTo.split(' ').includes(DAEMON) ||
      !s.After.split(' ').includes(DAEMON) || s.Restart !== 'no' || s.KillMode !== 'control-group' || !(seconds > 0 && seconds <= 1800))
    fail('CODING_FUNNEL_UNIT_UNVERIFIED');
}
async function dependencyMatches(baseline) {
  const current = await unitState(DAEMON);
  return current.ActiveState === 'active' && current.MainPID === baseline.unit.MainPID && current.InvocationID === baseline.unit.InvocationID;
}

async function runCodingFunnel({ root, settings, until, expectReview, ack, unitName, stateParent = DEFAULT_STATE,
  handleSignals = false, onProgress, hooks } = {}) {
  if (ack !== ACK || !/^[a-f0-9]{64}$/.test(expectReview || '')) fail('CODING_FUNNEL_CONFIRMATION_REQUIRED');
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') fail('CODING_FUNNEL_TLS_REQUIRED');
  if (typeof until !== 'string') fail('CODING_FUNNEL_PLAN_INVALID');
  const deadline = trialDeadline(until, 1800000);
  if (!hooks && deadline - Date.now() <= 60000) fail('CODING_FUNNEL_PREPARATION_EXPIRED');
  const report = { mode: 'bounded-project-funnel', evidence: hooks ? 'local-loopback-and-funnel-double' : 'external-client-evidence-required',
    publicAccess: false, externalMcpVerified: false, success: false, lifecyclePassed: false, until };
  const abort = new AbortController(), handlers = [];
  let control, funnel, readyWork, localContext, dependencyTimer, requestedStop, phase = 'preflight', cleanupWork;
  const stopFunnel = () => funnel ? cleanupWork ||= Promise.resolve().then(() => funnel.stop()) : Promise.resolve();
  const requestStop = reason => { requestedStop ||= reason; localContext?.stop(reason); abort.abort(); void stopFunnel().catch(() => {}); };
  const progress = (event, fields = {}) => { try { onProgress?.({ event, until, ...fields }); } catch {} };
  try {
    if (handleSignals) for (const name of ['SIGTERM', 'SIGINT', 'SIGUSR1']) {
      const handler = () => requestStop(name === 'SIGUSR1' ? 'panic' : 'stop');
      process.once(name, handler); handlers.push([name, handler]);
    }
    await (hooks?.verifyUnit || verifyOwnUnit)(unitName);
    const review = await codingReview({ root, settings, capture: hooks?.capture });
    if (digest(review) !== expectReview) fail('CODING_FUNNEL_REVIEW_STALE');
    root = review.project.root;
    control = await createCodingControl({ stateParent, onStop: requestStop,
      describe: () => ({ state: phase, root, until, publicAccess: report.publicAccess, origin: settings.expectedOrigin,
        ...(phase === 'external-ready' ? { credentialFile: localContext?.credentialFile } : {}) }) });
    if (abort.signal.aborted) fail('CODING_FUNNEL_STOPPED');
    report.local = await runLocalCodingTrial({ root, ack: LOCAL_ACK, until, signal: abort.signal, stateParent,
      onReady: context => {
        localContext = context;
        readyWork = (async () => {
          const current = await codingReview({ root, settings, capture: hooks?.capture });
          if (digest(current) !== expectReview) fail('CODING_FUNNEL_BASELINE_CHANGED');
          if (context.signal.aborted) fail('CODING_FUNNEL_STOPPED');
          phase = 'publish';
          const options = { executable: settings.executable, socketPath: settings.socketPath, workspaceRoots: [root],
            onUnsafe: () => { report.error ||= 'CODING_FUNNEL_ROUTE_UNSAFE'; requestStop('failed'); } };
          funnel = hooks?.createFunnel ? hooks.createFunnel(options) : new Funnel(() => {}, options);
          context.signal.addEventListener('abort', () => { void stopFunnel().catch(() => {}); }, { once: true });
          await funnel.prepare();
          if (context.signal.aborted) fail('CODING_FUNNEL_STOPPED');
          const origin = await funnel.start(context.port);
          if (context.signal.aborted) fail('CODING_FUNNEL_STOPPED');
          if (origin !== settings.expectedOrigin) fail('CODING_FUNNEL_ORIGIN_CHANGED');
          report.publicAccess = !hooks; report.publicationAttempted = true;
          // Open an existing file only. A late write cannot recreate a deleted credential path.
          const file = await fs.open(context.credentialFile, constants.O_RDWR | constants.O_NOFOLLOW);
          try {
            const st = await file.stat();
            if (!st.isFile() || st.uid !== process.getuid() || st.mode & 0o077 || st.size > 4096 || st.nlink !== 1)
              fail('CODING_FUNNEL_OFFER_UNTRUSTED');
            const offer = JSON.parse(await file.readFile('utf8'));
            const local = new URL(offer.mcpUrl);
            if (local.origin !== 'http://127.0.0.1:' + context.port || !/^\/mcp\/[a-f0-9]{64}$/.test(local.pathname) || offer.until !== until)
              fail('CODING_FUNNEL_OFFER_UNTRUSTED');
            const bytes = Buffer.from(JSON.stringify({ ...offer, mode: report.mode, mcpUrl: origin + local.pathname }) + '\n');
            if (context.signal.aborted) fail('CODING_FUNNEL_STOPPED');
            await file.truncate(0); await file.write(bytes, 0, bytes.length, 0); await file.sync();
          } finally { await file.close(); }
          if (context.signal.aborted) fail('CODING_FUNNEL_STOPPED');
          phase = 'external-ready'; report.readyReached = true;
          progress('external-ready', { healthUrl: origin + '/healthz', credentialFile: context.credentialFile });
          let checking = false;
          dependencyTimer = setInterval(() => {
            if (checking || context.signal.aborted) return;
            checking = true;
            void Promise.resolve().then(() => (hooks?.dependencyMatches || dependencyMatches)(review.baseline))
              .then(matches => { if (!matches) { report.error ||= 'CODING_FUNNEL_DEPENDENCY_CHANGED'; requestStop('failed'); } })
              .catch(() => { report.error ||= 'CODING_FUNNEL_DEPENDENCY_UNVERIFIED'; requestStop('failed'); })
              .finally(() => { checking = false; });
          }, 1000);
          if (hooks?.onPublished) await hooks.onPublished(context);
        })();
        // The local controller races cancellation against this preparation work.
        readyWork.catch(e => { if (!context.signal.aborted) { report.error ||= safeCode(e); requestStop('failed'); } });
        return readyWork;
      } });
  } catch (e) { report.error ||= safeCode(e); requestStop('failed'); }
  finally {
    phase = 'closing'; clearInterval(dependencyTimer);
    await stopFunnel().catch(() => { report.error ||= 'CODING_FUNNEL_CLEANUP_UNVERIFIED'; });
    // Publication is cancellation-aware; wait for late preparation before claiming closure.
    await readyWork?.catch(e => { if (!report.local?.readyReached) report.error ||= safeCode(e); });
    report.tunnelCleanup = funnel ? funnel.status().cleanup.state : 'not-started';
    report.lifecyclePassed = report.readyReached === true && report.local?.success === true &&
      report.tunnelCleanup === 'verified' && !report.error;
    if (control) {
      try { const result = await control.finish({ cleanupVerified: (!report.local || report.local.backendClosed === true && report.local.commandsStopped === true &&
        report.local.credentialsRemoved === true) && (!funnel || report.tunnelCleanup === 'verified') });
        report.controlRemoved = result.registrationRemoved;
        if (!report.controlRemoved) report.lifecyclePassed = false; }
      catch { report.controlRemoved = false; report.error ||= 'CODING_CONTROL_CLEANUP_UNVERIFIED'; report.lifecyclePassed = false; }
    }
    for (const [name, handler] of handlers) process.removeListener(name, handler);
    report.requestedStop = requestedStop || report.local?.stopReason;
    progress('closed', { lifecyclePassed: report.lifecyclePassed });
  }
  return report;
}

if (require.main === module) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log('Single-project Funnel: --check|--run --root ABS --origin HTTPS_ORIGIN --until UTC_ISO [--expect-review SHA256].');
    console.log('--check is read-only. --run requires a new approved public window, ACK and its reviewed transient unit.');
  } else (async () => {
    const args = process.argv.slice(2), mode = args.shift(), values = {};
    if (!['--check', '--run'].includes(mode) || args.length % 2) fail('CODING_FUNNEL_OPTIONS_INVALID');
    for (let i = 0; i < args.length; i += 2) {
      if (!['--root', '--origin', '--until', '--expect-review'].includes(args[i]) || Object.hasOwn(values, args[i])) fail('CODING_FUNNEL_OPTIONS_INVALID');
      values[args[i]] = args[i + 1];
    }
    if (!values['--root'] || !values['--origin'] || !values['--until'] || mode === '--check' && values['--expect-review']) fail('CODING_FUNNEL_OPTIONS_INVALID');
    const options = { root: values['--root'], until: values['--until'], settings: { expectedOrigin: values['--origin'],
      executable: process.env.LB_TAILSCALE, socketPath: process.env.LB_TAILSCALE_SOCKET } };
    if (mode === '--check') {
      const result = await checkCodingFunnel(options); console.log(JSON.stringify(result, null, 2)); return result.ready;
    }
    if (typeof require('node:http').setGlobalProxyFromEnv === 'function') require('node:http').setGlobalProxyFromEnv();
    const result = await runCodingFunnel({ ...options, expectReview: values['--expect-review'], ack: process.env.LOCALBRIDGE_CODING_FUNNEL_ACK,
      unitName: process.env.LOCALBRIDGE_CODING_UNIT, handleSignals: true, onProgress: event => console.error(JSON.stringify(event)) });
    console.log(JSON.stringify(result, null, 2)); return result.lifecyclePassed;
  })().then(ok => { if (!ok) process.exitCode = 1; }).catch(() => {
    console.error('CODING_FUNNEL_REFUSED: inspect options, reviewed scope and unit; no secrets echoed.'); process.exitCode = 1;
  });
}
module.exports = { codingReview, buildCodingPlan, checkCodingFunnel, runCodingFunnel, runtimeSeconds, verifyOwnUnit, ACK };
