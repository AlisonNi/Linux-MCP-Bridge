'use strict';
// Local operator workflow. No MCP authorization tool, daemon start, or saved plan.
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline/promises');
const { checkCodingFunnel } = require('./coding-funnel-trial.cjs');
const { DEFAULT_STATE } = require('./coding-control.cjs');
const { trialDeadline } = require('./funnel-trial.cjs');
const { healthUrl } = require('./funnel-health-check.cjs');
const LB = path.join(__dirname, 'lb');
const fail = code => { throw new Error(code); };
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";

function parseOptions(args, env = process.env, now = Date.now()) {
  const mode = args[0], values = {};
  if (!['check', 'start'].includes(mode) || args.length % 2 !== 1) fail('CODING_SESSION_OPTIONS_INVALID');
  for (let i = 1; i < args.length; i += 2) {
    if (!['--root', '--origin', '--until', '--minutes', '--expect-review'].includes(args[i]) ||
        Object.hasOwn(values, args[i]) || typeof args[i + 1] !== 'string') fail('CODING_SESSION_OPTIONS_INVALID');
    values[args[i]] = args[i + 1];
  }
  if (!values['--root'] || !values['--origin'] || values['--until'] && values['--minutes'] ||
      mode === 'check' && values['--expect-review'] || mode === 'start' &&
      (!values['--until'] || values['--minutes'] || !/^[a-f0-9]{64}$/.test(values['--expect-review'] || '')))
    fail('CODING_SESSION_OPTIONS_INVALID');
  let until = values['--until'];
  if (!until) {
    const minutes = values['--minutes'] ?? '30';
    if (!/^(?:[2-9]|[12][0-9]|30)$/.test(minutes)) fail('CODING_SESSION_MINUTES_INVALID');
    until = new Date(now + Number(minutes) * 60000).toISOString();
  }
  if (env.LB_CODING_STATE_DIR && path.resolve(env.LB_CODING_STATE_DIR) !== DEFAULT_STATE)
    fail('CODING_SESSION_STATE_MISMATCH');
  const options = { root: values['--root'], until, expectReview: values['--expect-review'],
    settings: { expectedOrigin: values['--origin'], executable: env.LB_TAILSCALE, socketPath: env.LB_TAILSCALE_SOCKET } };
  validate(options, now);
  return { mode, options };
}
function validate(options, now = Date.now()) {
  for (const value of [options.root, options.settings?.executable, options.settings?.socketPath])
    if (typeof value !== 'string' || !path.isAbsolute(value) || value.length > 4096 || /[\x00-\x1f\x7f]/.test(value))
      fail('CODING_SESSION_PATHS_REQUIRED');
  try { healthUrl(options.settings.expectedOrigin); } catch { fail('CODING_SESSION_ORIGIN_INVALID'); }
  if (trialDeadline(options.until, 1800000, now) - now <= 60000) fail('CODING_SESSION_PREPARATION_EXPIRED');
}
async function hasRegistration() {
  try { await fs.lstat(path.join(DEFAULT_STATE, 'control.json')); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
function recovery(code) {
  if (code === 'CODING_SESSION_ACTIVE_OR_STALE_CONTROL')
    return 'Run scripts/lb coding-status. Finish the current window or inspect ownership/cleanup; never delete a stale registration blindly.';
  if (code === 'DEPENDENCY_MANAGED_POLICY_UNVERIFIED' || code === 'DEPENDENCY_OWNER_OR_ENDPOINT_UNVERIFIED')
    return 'The existing private daemon must already be active with verified ownership. Use the reviewed maintenance/recovery procedure; this command never starts or repairs it.';
  if (code === 'DEPENDENCY_BUSINESS_ACTIVE_OR_UNKNOWN')
    return 'Inspect scripts/lb status and arrange a maintenance window. Do not stop unrelated work just to pass preflight.';
  if (/STALE|CHANGED/.test(code)) return 'Run coding-check again, inspect the new scope/digest/deadline, and confirm a new start explicitly.';
  return 'Check the explicit project, private Tailscale paths, original deadline and preflight code. No automatic recovery or publication was attempted.';
}
function agentPrompt(root) {
  return '仅使用本次新增的LocalBridge连接。先调用connection_info和workspace_info，核对root=' + JSON.stringify(root) +
    '，write/commands=true、shell/desktop=false、commandMode=sandbox、hostShellAllowed=false；不符就停止。' +
    '检查accessWindow并按剩余时间安排工作。任务目标和允许修改范围由用户另行明确；未给出时仅做只读检查并询问，不把计划文件当成扩大授权。' +
    '阅读现有PROJECT_PLAN.md（若有）和相关代码，保留用户改动，按最新文件version做最小修改；命令未完成就查询同一jobId。' +
    '不要复制工程、初始化Git、安装依赖或修改系统服务，除非用户明确授权。临近结束保存计划、原jobId、真实验证结果和下一步；' +
    '重连后先查原作业/文件状态，不自动重跑。不要在报告中展示连接地址或token。';
}
async function prepareSession(options, { check = checkCodingFunnel, registered = hasRegistration, now = Date.now } = {}) {
  validate(options, now());
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') fail('CODING_SESSION_TLS_REQUIRED');
  if (await registered()) return { ready: false, publicAccess: false, changesApplied: false, authorizationGranted: false,
    code: 'CODING_SESSION_ACTIVE_OR_STALE_CONTROL', recovery: recovery('CODING_SESSION_ACTIVE_OR_STALE_CONTROL') };
  const report = await check(options);
  const result = { ...report, publicAccess: false, changesApplied: false, authorizationGranted: false,
    scope: { root: options.root, origin: options.settings.expectedOrigin, write: true, commands: true,
      shell: false, desktop: false, commandMode: 'sandbox' }, until: options.until };
  if (report.ready) {
    const args = ['coding-start', '--root', options.root, '--origin', options.settings.expectedOrigin,
      '--until', options.until, '--expect-review', report.reviewDigest];
    result.startCommand = [LB, ...args].map(quote).join(' ');
    result.agentPrompt = agentPrompt(options.root);
    result.operatorCommands = { status: 'scripts/lb coding-status', url: 'scripts/lb coding-url',
      stop: 'scripts/lb coding-stop', emergency: 'scripts/lb panic' };
    result.note = 'Read-only review, not authorization or publication. Start requires PUBLIC and fresh preflight. The deadline is absolute and is not renewed while waiting.';
  } else result.recovery = recovery(report.code || 'CODING_SESSION_UNAVAILABLE');
  return result;
}
async function launchPlan(plan) {
  return new Promise((resolve, reject) => {
    // argv only: project paths and shell punctuation are never evaluated.
    const child = spawn('/usr/bin/systemd-run', plan.args, { stdio: 'inherit' });
    child.once('error', () => reject(new Error('CODING_SESSION_LAUNCH_UNAVAILABLE')));
    child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGINT' ? 130 : 1)));
  });
}
async function startSession(options, { confirm, launch = launchPlan, ...dependencies } = {}) {
  const pinned = { root: options.root, until: options.until, expectReview: options.expectReview, settings: { ...options.settings } };
  if (!/^[a-f0-9]{64}$/.test(pinned.expectReview || '') || typeof confirm !== 'function') fail('CODING_SESSION_CONFIRMATION_REQUIRED');
  const inspect = async () => {
    const report = await prepareSession(pinned, dependencies);
    if (!report.ready) fail(report.code || 'CODING_SESSION_NOT_READY');
    if (report.reviewDigest !== pinned.expectReview) fail('CODING_SESSION_REVIEW_STALE');
    return report;
  };
  const first = await inspect();
  if (await confirm(first) !== true) return { started: false, code: 'CODING_SESSION_CANCELLED', exitCode: 1 };
  const current = await inspect(); // Recheck after the operator's wait, without moving the deadline.
  const exitCode = await launch(current.plan);
  return { started: true, until: pinned.until, exitCode };
}
async function main(args) {
  if (args.length === 1 && args[0] === '--help' || args.length === 2 && ['check', 'start'].includes(args[0]) && args[1] === '--help') {
    console.log('Local Coding workflow: check --root ABS --origin HTTPS_ORIGIN [--minutes 2..30 | --until UTC_ISO]');
    console.log('start --root ABS --origin HTTPS_ORIGIN --until UTC_ISO --expect-review SHA256');
    console.log('Requires explicit LB_TAILSCALE/LB_TAILSCALE_SOCKET; never starts the daemon. PUBLIC is required before submitting the bounded unit.');
    return;
  }
  const { mode, options } = parseOptions(args);
  if (mode === 'check') {
    const report = await prepareSession(options); console.log(JSON.stringify(report, null, 2));
    if (!report.ready) process.exitCode = 1;
  } else {
    const result = await startSession(options, { confirm: async report => {
      console.log('Selected Coding project: ' + JSON.stringify(report.scope.root));
      console.log('write/commands=true; sandbox; shell/desktop=false; until ' + report.until);
      console.log('Only this project is selected. The daemon must already be running; no deadline renewal.');
      const terminal = createInterface({ input: process.stdin, output: process.stdout });
      try { return await terminal.question('Type PUBLIC to start: ') === 'PUBLIC'; }
      catch { return false; } finally { terminal.close(); }
    } });
    process.exitCode = result.exitCode;
  }
}
if (require.main === module) main(process.argv.slice(2)).catch(error => {
  const code = String(error.message || '').split(':', 1)[0];
  console.error(/^(CODING|DEPENDENCY|FUNNEL|TRIAL|PUBLIC)_[A-Z_]+$/.test(code) ? code + ': ' + recovery(code) : 'CODING_SESSION_UNAVAILABLE');
  process.exitCode = 1;
});
module.exports = { parseOptions, prepareSession, startSession, agentPrompt };
