'use strict';
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { z } = require('zod');
const { inspectLinux } = require('./device.cjs');

const sourceId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}(?![\s\S])/);
const sourceSchema = z.object({
  id: sourceId,
  unit: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,119}\.service(?![\s\S])/),
  manager: z.enum(['system', 'user']),
  status: z.boolean().default(false),
  journal: z.boolean().default(false),
  includeMessages: z.boolean().default(false)
}).strict().refine(source => (source.status || source.journal) && (!source.includeMessages || source.journal));
const policySchema = z.object({
  hostObserve: z.boolean().default(false),
  sources: z.array(sourceSchema).max(16).default([])
}).strict().refine(policy => new Set(policy.sources.map(source => source.id)).size === policy.sources.length);

function normalizeLinuxObservation(value) {
  if (value === undefined) return null;
  const result = policySchema.safeParse(value);
  if (!result.success) throw new Error('CONFIG_INVALID: invalid linuxObservation grants');
  const policy = result.data;
  return policy.hostObserve || policy.sources.length ? policy : null;
}

const execute = promisify(execFile);
const unitFields = ['Id', 'LoadState', 'ActiveState', 'SubState', 'Result', 'ExecMainStatus'];
const unavailable = reason => ({ available: false, reason });
let activeQueries = 0;

async function readCommand(file, args, options) {
  if (activeQueries >= 4) throw new Error('BUSY: Linux diagnostic query capacity reached');
  activeQueries++;
  try { return await execute(file, args, options); }
  finally { activeQueries--; }
}

function commandFailure(error) {
  if (error.message?.startsWith('BUSY:')) throw error;
  if (error.code === 'ENOENT') return unavailable('UTILITY_UNAVAILABLE');
  if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return unavailable('OUTPUT_LIMIT');
  if (error.killed) return unavailable('TIMEOUT');
  if (error.code === 'EACCES' || error.code === 'EPERM' ||
      /permission denied|insufficient permissions|access denied/i.test(error.stderr ?? '')) return unavailable('ACCESS_DENIED');
  if (/failed to connect to bus/i.test(error.stderr ?? '')) return unavailable('MANAGER_UNAVAILABLE');
  return unavailable('QUERY_FAILED');
}

function unitStatus(source, stdout) {
  const values = new Map(stdout.trimEnd().split('\n').map(line => {
    const i = line.indexOf('=');
    return [line.slice(0, i), line.slice(i + 1)];
  }));
  if (values.get('Id') !== source.unit) return unavailable('UNIT_IDENTITY_UNVERIFIED');
  if (values.get('LoadState') === 'not-found') return unavailable('UNIT_NOT_FOUND');
  const state = field => (/^[a-z0-9-]{1,48}$/.test(values.get(field) ?? '') ? values.get(field) : null);
  const loadState = state('LoadState'), activeState = state('ActiveState'), subState = state('SubState');
  if (!loadState || !activeState || !subState) return unavailable('INVALID_UNIT_RESPONSE');
  const exitStatus = values.get('ExecMainStatus') ?? '';
  return { available: true, loadState, activeState, subState,
    result: state('Result'), execMainStatus: /^\d{1,9}$/.test(exitStatus) ? Number(exitStatus) : null };
}

function journalPage(stdout, match, since, until, limit, includeMessages) {
  const entries = [];
  const lines = stdout.trim().split('\n').filter(Boolean);
  for (const line of lines.slice(-limit)) {
    let row;
    try { row = JSON.parse(line); }
    catch { return unavailable('INVALID_JOURNAL_RESPONSE'); }
    if (!row || !Object.entries(match).every(([key, value]) => row[key] === value)) return unavailable('JOURNAL_SCOPE_UNVERIFIED');
    const timestamp = row.__REALTIME_TIMESTAMP;
    if (typeof timestamp !== 'string' || !/^\d{1,16}$/.test(timestamp)) return unavailable('INVALID_JOURNAL_RESPONSE');
    const timeMs = Math.floor(Number(timestamp) / 1000);
    if (timeMs < since * 1000 || timeMs > until * 1000) return unavailable('JOURNAL_SCOPE_UNVERIFIED');
    const priority = typeof row.PRIORITY === 'string' && /^[0-7]$/.test(row.PRIORITY) ? Number(row.PRIORITY) : null;
    const entry = { timestamp: new Date(timeMs).toISOString(), priority };
    if (includeMessages) {
      entry.message = typeof row.MESSAGE === 'string' ? row.MESSAGE.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 1024) : null;
      entry.messageTruncated = typeof row.MESSAGE !== 'string' || row.MESSAGE.length > 1024;
    }
    entries.push(entry);
  }
  return { available: true, since: new Date(since * 1000).toISOString(), until: new Date(until * 1000).toISOString(),
    entries, truncated: lines.length > limit, visibility: 'service-account-visible' };
}

async function queryLinuxDiagnostics(workspace, args, { run = readCommand, now = Date.now } = {}) {
  const { sourceId: id, kind, lookbackSeconds, limit, maxPriority } = args;
  const grant = workspace.linuxObservation?.sources.find(source => source.id === id);
  if (!grant?.[kind]) throw new Error('PERMISSION_DENIED: diagnostic source or operation is not granted');
  if (kind === 'status' && [lookbackSeconds, limit, maxPriority].some(value => value !== undefined))
    throw new Error('INVALID_ARGUMENT: journal filters apply only to kind=journal');
  const response = { sourceId: id, kind, sampledAt: new Date(now()).toISOString() };
  const uid = process.getuid();
  const options = { timeout: 2500, killSignal: 'SIGKILL', maxBuffer: 512 * 1024,
    env: { LC_ALL: 'C', SYSTEMD_COLORS: '0', ...(grant.manager === 'user' ? { XDG_RUNTIME_DIR: '/run/user/' + uid } : {}) },
    cwd: '/' };
  const common = ['--' + grant.manager, '--no-pager'];
  let result;
  try {
    if (kind === 'status') {
      const { stdout } = await run('/usr/bin/systemctl',
        [...common, '--no-ask-password', 'show', '--property=' + unitFields.join(','), '--', grant.unit], options);
      result = unitStatus(grant, stdout);
    } else {
      const until = Math.floor(Date.parse(response.sampledAt) / 1000);
      const since = until - (lookbackSeconds ?? 900);
      const pageLimit = limit ?? 20;
      const match = grant.manager === 'system' ? { _SYSTEMD_UNIT: grant.unit }
        : { _SYSTEMD_USER_UNIT: grant.unit, _SYSTEMD_OWNER_UID: String(uid) };
      const fields = ['PRIORITY', ...Object.keys(match)];
      if (grant.includeMessages) fields.push('MESSAGE');
      const { stdout, stderr } = await run('/usr/bin/journalctl',
        [...common, '--boot=0', '--since=@' + since, '--until=@' + until, '--lines=' + (pageLimit + 1),
          '--output=json', '--output-fields=' + fields.join(','),
          ...(maxPriority === undefined ? [] : ['--priority=0..' + maxPriority]), '--',
          ...Object.entries(match).map(([key, value]) => key + '=' + value)], options);
      if (/permission denied|insufficient permissions|access denied/i.test(stderr ?? '')) result = unavailable('ACCESS_DENIED');
      else if (/no journal files were found/i.test(stderr ?? '')) result = unavailable('JOURNAL_UNAVAILABLE');
      else result = journalPage(stdout, match, since, until, pageLimit, grant.includeMessages);
    }
  } catch (error) { result = commandFailure(error); }
  return { ...response, ...result };
}

function listCapabilities(workspace, extraCapabilities = []) {
  const policy = workspace.linuxObservation ?? { hostObserve: false, sources: [] };
  const capability = (id, allowed) => ({ id, support: 'supported', access: allowed ? 'allowed' : 'denied', verification: 'not_tested' });
  return { scope: 'host', accessBasis: 'workspace_policy', capabilities: [
    capability('host.observe', policy.hostObserve),
    capability('unit.status', policy.sources.some(source => source.status)),
    capability('logs.read', policy.sources.some(source => source.journal)),
    ...extraCapabilities
  ], sources: policy.sources.map(source => ({ sourceId: source.id, status: source.status,
    journal: source.journal, includesMessages: source.includeMessages })) };
}

function registerLinuxTools(tool, policy, { hardwareCapabilities } = {}) {
  tool('list_capabilities', 'List this workspace’s Linux observation and hardware grants with support, access, and verification state.',
    {}, (_args, workspace) => listCapabilities(workspace, hardwareCapabilities ? hardwareCapabilities(workspace) : []));
  if (policy?.hostObserve) tool('inspect_environment', 'Read a bounded Linux host snapshot. Tool presence is metadata only.',
    { cpuSampleMs: z.number().int().min(50).max(1000).default(100).describe('CPU sampling interval in milliseconds.') },
    ({ cpuSampleMs }, workspace) => {
      if (!workspace.linuxObservation?.hostObserve) throw new Error('PERMISSION_DENIED: host observation is not granted');
      return inspectLinux(workspace.root, cpuSampleMs);
    });
  if (policy?.sources.length) tool('query_diagnostics', 'Read an approved unit status or a bounded window of its current-boot journal. Use a sourceId from list_capabilities.',
    { sourceId: sourceId.describe('Owner-configured diagnostic source alias.'), kind: z.enum(['status', 'journal']),
      lookbackSeconds: z.number().int().min(1).max(3600).optional().describe('Journal lookback in seconds. Default 900.'),
      limit: z.number().int().min(1).max(50).optional().describe('Maximum journal entries. Default 20.'),
      maxPriority: z.number().int().min(0).max(7).optional().describe('Include journal priorities 0 through this value.') },
    (args, workspace) => queryLinuxDiagnostics(workspace, args));
}

module.exports = { normalizeLinuxObservation, queryLinuxDiagnostics, registerLinuxTools };
