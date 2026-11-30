'use strict';
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: same } = require('node:util');
const { normalizeConfig } = require('./config.cjs');
const { DEFAULTS, archiveWorkspaceKey, archiveJobId } = require('./job-archive.cjs');
const { authorizationFingerprint } = require('./worker-guard.cjs');
const { MARKER } = require('./worker-prototype.cjs');
const { readPrivate } = require('./worker-product-scope.cjs');
const { readClosedOwnerScope } = require('./worker-owner-maintenance.cjs');
const { outputSchema } = require('./tool-schemas.cjs');

const metadataLimit = Math.min(1024 * 1024, Math.floor(DEFAULTS.perJobBytes / 4));
const resultSchema = outputSchema('get_command_output').omit({ archivedLog: true, accessWindow: true }).strip();
const maxIndexEntries = DEFAULTS.maxJobs * 4; // Metadata, logs and abandoned staging files.
const fail = (code = 'OWNER_JOB_UNVERIFIED') => { throw Object.assign(new Error(code), { code }); };
const stamp = st => [st.dev, st.ino, st.mode, st.uid, st.nlink, st.size, st.mtimeNs, st.ctimeNs];

async function authorize(directory, context) {
  const config = await readPrivate(directory, 'prototype.json', { limit: 65536 });
  const workspaces = await normalizeConfig(config, () => directory);
  const [workspace] = workspaces;
  const expected = context.workspace;
  if (workspaces.length !== 1 || config.prototype?.mode !== MARKER || config.prototype.deadline !== context.deadline ||
      !workspace.enabled || !workspace.commands || workspace.publicReadOnly || workspace.id !== expected.id ||
      workspace.root !== expected.root || authorizationFingerprint(workspace, Date.parse(context.deadline)) !== context.authorizationHash)
    fail('OWNER_JOB_ACCESS_REFUSED');
  const root = await fs.lstat(workspace.root, { bigint: true });
  if (!root.isDirectory() || String(root.dev) !== expected.dev || String(root.ino) !== expected.ino ||
      await fs.realpath(workspace.root) !== workspace.root) fail('OWNER_JOB_ACCESS_REFUSED');
}

async function archiveState(directory) {
  const st = await fs.lstat(directory, { bigint: true });
  if (!st.isDirectory() || st.uid !== BigInt(process.getuid()) || (st.mode & 0o777n) !== 0o700n ||
      await fs.realpath(directory) !== directory) fail();
  for (const name of ['.lock', '.lock-recovery']) {
    try { await fs.lstat(path.join(directory, name)); fail(); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return stamp(st);
}

async function openArchive(descriptorPath) {
  const scope = await readClosedOwnerScope(descriptorPath);
  const directory = path.dirname(descriptorPath);
  const archive = path.join(directory, 'jobs');
  await authorize(directory, scope.context);
  const initial = await archiveState(archive);
  return { archive, context: scope.context, async verify() {
    await authorize(directory, scope.context);
    if (!same(scope, await readClosedOwnerScope(descriptorPath)) ||
        !same(initial, await archiveState(archive))) fail();
  } };
}

function belongsTo(record, context, jobId) {
  return record?.version === 1 && record.jobId === jobId && record.workspaceId === context.workspace.id &&
    record.workspaceKey === archiveWorkspaceKey(context.workspace.root) && record.runtimeInstanceId === context.workerRuntimeInstanceId;
}

function retained(record, now = Date.now()) {
  const age = now - record.createdAt;
  return Number.isSafeInteger(record.createdAt) && record.createdAt > 0 && age >= 0 && age <= DEFAULTS.retentionMs;
}

function confirmedResult(record) {
  const snapshot = resultSchema.safeParse(record.snapshot);
  if (!snapshot.success || !snapshot.data.completed || !['exited', 'killed'].includes(snapshot.data.status) ||
      !Number.isFinite(Date.parse(snapshot.data.startedAt)) || !Number.isFinite(Date.parse(snapshot.data.endedAt)))
    fail('JOB_INTERRUPTED');
  const result = snapshot.data;
  if (result.jobId !== record.jobId || result.sourceRuntimeInstanceId !== record.runtimeInstanceId ||
      typeof record.truncated !== 'boolean' || result.archiveState !== (record.truncated ? 'truncated' : 'complete') ||
      !Number.isSafeInteger(record.logBytes) || record.logBytes < 0 || record.logBytes > DEFAULTS.perJobBytes - metadataLimit ||
      !Number.isSafeInteger(record.totalBytes) || record.totalBytes < record.logBytes ||
      record.truncated !== (record.totalBytes > record.logBytes)) fail();
  return result;
}

function verifyLogStat(st, record) {
  if (!st.isFile() || st.uid !== BigInt(process.getuid()) || (st.mode & 0o777n) !== 0o600n ||
      st.nlink !== 1n || st.size !== BigInt(record.logBytes)) fail();
}

async function readLog(file, record, offset, limit) {
  const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = await handle.stat({ bigint: true });
    verifyLogStat(st, record);
    let page;
    if (offset !== undefined) {
      if (offset > record.logBytes) fail('INVALID_LOG_RANGE');
      const buffer = Buffer.alloc(Math.min(limit + 3, record.logBytes - offset));
      let read = 0;
      while (read < buffer.length) {
        const { bytesRead } = await handle.read(buffer, read, buffer.length - read, offset + read);
        if (!bytesRead) fail();
        read += bytesRead;
      }
      if (buffer.length && (buffer[0] & 0xc0) === 0x80) fail('INVALID_LOG_RANGE');
      let end = Math.min(limit, buffer.length);
      while (end > 0 && end < buffer.length && (buffer[end] & 0xc0) === 0x80) end--;
      page = { content: buffer.subarray(0, end).toString('utf8'), offset, nextOffset: offset + end,
        hasMore: offset + end < record.logBytes, storedBytes: record.logBytes, totalBytes: record.totalBytes,
        truncated: record.truncated, completedResultAvailable: true, totalBytesKnown: true,
        sourceRuntimeInstanceId: record.runtimeInstanceId };
    }
    const original = stamp(st);
    if (!same(original, stamp(await handle.stat({ bigint: true }))) ||
        !same(original, stamp(await fs.lstat(file, { bigint: true })))) fail();
    return { page, pin: original };
  } finally { await handle.close(); }
}

async function readOwnerJob(descriptorPath, jobId, { logOffset, logBytes = 65536 } = {}) {
  if (!archiveJobId(jobId)) fail('INVALID_JOB_ID');
  if (logOffset !== undefined && (!Number.isSafeInteger(logOffset) || logOffset < 0) ||
      !Number.isInteger(logBytes) || logBytes < 4 || logBytes > 65536) fail('INVALID_LOG_RANGE');
  const { archive, context, verify } = await openArchive(descriptorPath);
  const name = jobId + '.json';
  let record;
  try { record = await readPrivate(archive, name, { limit: metadataLimit }); }
  catch (error) { if (error.code === 'ENOENT') fail('JOB_NOT_FOUND'); throw error; }
  if (!belongsTo(record, context, jobId) || !retained(record)) fail('JOB_NOT_FOUND');
  const result = confirmedResult(record);
  const logFile = path.join(archive, jobId + '.log');
  const { page: archivedLog, pin: logPin } = await readLog(logFile, record, logOffset, logBytes);
  if (!same(record, await readPrivate(archive, name, { limit: metadataLimit })) ||
      !same(logPin, stamp(await fs.lstat(logFile, { bigint: true }))) ||
      !retained(record)) fail();
  await verify();
  return { status: 'complete', evidence: 'saved-job-archive', jobId,
    result: { ...result, historyRecovered: true, ...(archivedLog ? { archivedLog } : {}) },
    admitted: false, deploymentReady: false, automaticReplay: false };
}

async function listOwnerJobs(descriptorPath) {
  const { archive, context, verify } = await openArchive(descriptorPath);
  const pins = new Map(), jobs = [];
  const inspect = async file => fs.lstat(path.join(archive, file), { bigint: true });
  let entries = 0, metadataBytes = 0n;
  for await (const entry of await fs.opendir(archive)) {
    if (++entries > maxIndexEntries) fail('OWNER_JOB_INDEX_LIMIT');
    const name = entry.name;
    if (!name.endsWith('.json')) continue;
    const jobId = name.slice(0, -5);
    if (!archiveJobId(jobId)) continue;
    const metadataStat = await inspect(name);
    metadataBytes += metadataStat.size;
    if (metadataBytes > BigInt(DEFAULTS.totalBytes)) fail('OWNER_JOB_INDEX_LIMIT');
    const record = await readPrivate(archive, name, { limit: metadataLimit });
    pins.set(name, stamp(metadataStat));
    if (!belongsTo(record, context, jobId) || !retained(record)) continue;
    if (jobs.length >= DEFAULTS.maxJobs) fail('OWNER_JOB_INDEX_LIMIT');
    const row = { jobId, createdAt: new Date(record.createdAt).toISOString() };
    try {
      const result = confirmedResult(record);
      const log = jobId + '.log', st = await inspect(log);
      verifyLogStat(st, record);
      pins.set(log, stamp(st));
      jobs.push({ ...row, resultState: 'confirmed', status: result.status, success: result.success, archiveState: result.archiveState });
    } catch (error) {
      if (!['JOB_INTERRUPTED', 'OWNER_JOB_UNVERIFIED', 'ENOENT'].includes(error.code)) throw error;
      jobs.push({ ...row, resultState: error.code === 'JOB_INTERRUPTED' ? 'interrupted' : 'unverified' });
    }
  }
  for (const [name, original] of pins) {
    if (!same(original, stamp(await inspect(name)))) fail();
  }
  await verify();
  const now = Date.now();
  const retainedJobs = jobs.filter(row => retained({ createdAt: Date.parse(row.createdAt) }, now));
  retainedJobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.jobId.localeCompare(b.jobId, 'en'));
  return { status: 'complete', evidence: 'saved-job-index', workerRuntimeInstanceId: context.workerRuntimeInstanceId,
    jobs: retainedJobs, admitted: false, deploymentReady: false, automaticReplay: false };
}
module.exports = { readOwnerJob, listOwnerJobs };
