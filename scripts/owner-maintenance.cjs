'use strict';
// Local client only. Never creates an owner, starts units or calls an MCP tool.
const crypto = require('node:crypto');
const { connectOwnerMaintenance, readDiagnostic, ACK } = require('../src/worker-owner-maintenance.cjs');
const fail = () => { throw new Error('OWNER_MAINTENANCE_OPTIONS_REFUSED'); };
const WAIT_EXPIRED = 'OWNER_MAINTENANCE_WAIT_EXPIRED';
function jobOptions(args) {
  const [, descriptorPath, jobId, ...flags] = args;
  if (!descriptorPath || !require('../src/job-archive.cjs').archiveJobId(jobId)) fail();
  const values = new Map();
  for (let i = 0; i < flags.length; i += 2) {
    const [key, value] = flags.slice(i, i + 2);
    if (!['--log-offset', '--log-bytes'].includes(key) || values.has(key) ||
        !/^\d+$/.test(value || '') || !Number.isSafeInteger(Number(value))) fail();
    values.set(key, Number(value));
  }
  const logOffset = values.get('--log-offset'), logBytes = values.get('--log-bytes');
  if (logBytes !== undefined && (logOffset === undefined || logBytes < 4 || logBytes > 65536)) fail();
  return { descriptorPath, jobId, logOffset, logBytes };
}
function options(args) {
  if (args.length === 0 || args.length === 1 && args[0] === '--help') return null;
  const action = ({ '--status': 'status', '--handoff': 'handoff', '--stop': 'stop', '--result': 'result', '--active-jobs': 'active-jobs' })[args[0]];
  if (!action || !args[1]) fail();
  const values = new Map();
  for (let i = 2; i < args.length; i += 2) {
    if (!['--request-id', '--expect-runtime', '--expect-epoch', '--reason', '--ack', '--wait-ms'].includes(args[i]) || !args[i + 1] || values.has(args[i])) fail();
    values.set(args[i], args[i + 1]);
  }
  const operationId = values.get('--request-id'), ack = values.get('--ack'), waitMs = values.has('--wait-ms') ? Number(values.get('--wait-ms')) : 0;
  if (!Number.isInteger(waitMs) || waitMs < 0 || waitMs > 51000) fail();
  if (['status', 'active-jobs'].includes(action) && values.size) fail();
  if (action === 'result' && (!operationId || [...values.keys()].some(key => !['--request-id', '--wait-ms'].includes(key)))) fail();
  if (['handoff', 'stop', 'result'].includes(action) && !/^[a-f0-9-]{36}$/i.test(operationId || '')) fail();
  if (action === 'handoff' && (ack !== ACK || !values.get('--expect-runtime') || !/^[1-9]\d*$/.test(values.get('--expect-epoch') || '') ||
      [...values.keys()].some(k => !['--request-id', '--expect-runtime', '--expect-epoch', '--ack', '--wait-ms'].includes(k)))) fail();
  if (action === 'stop' && (ack !== ACK || !['stop', 'panic'].includes(values.get('--reason')) ||
      [...values.keys()].some(k => !['--request-id', '--reason', '--ack', '--wait-ms'].includes(k)))) fail();
  return { descriptorPath: args[1], waitMs, input: { action, ...(operationId ? { operationId } : {}),
    ...(action === 'handoff' ? { expectedRuntimeInstanceId: values.get('--expect-runtime'), expectedEpoch: Number(values.get('--expect-epoch')), ack } : {}),
    ...(action === 'stop' ? { reason: values.get('--reason'), ack } : {}) } };
}
async function run(args) {
  if (args[0] === '--job' || args[0] === '--jobs') {
    const list = args[0] === '--jobs';
    if (list && (args.length !== 2 || !args[1])) fail();
    const { descriptorPath, jobId, logOffset, logBytes } = list ? { descriptorPath: args[1] } : jobOptions(args);
    const { listOwnerJobs, readOwnerJob } = require('../src/worker-owner-results.cjs');
    try {
      if (list) return await listOwnerJobs(descriptorPath);
      return await readOwnerJob(descriptorPath, jobId, { logOffset, logBytes });
    }
    catch (error) {
      const code = ['JOB_INTERRUPTED', 'JOB_NOT_FOUND', 'OWNER_JOB_ACCESS_REFUSED', 'INVALID_LOG_RANGE', 'OWNER_JOB_INDEX_LIMIT'].includes(error.code)
        ? error.code : 'OWNER_JOB_UNVERIFIED';
      return { status: code === 'OWNER_JOB_UNVERIFIED' ? 'unknown' : 'refused', code, jobId,
        admitted: false, deploymentReady: false, automaticReplay: false };
    }
  }
  const parsed = options(args);
  if (!parsed) return { usage: ['node scripts/owner-maintenance.cjs --status <absolute-owner-maintenance.json>',
    'node scripts/owner-maintenance.cjs --active-jobs <descriptor>',
    'node scripts/owner-maintenance.cjs --handoff <descriptor> --request-id <uuid> --expect-runtime <uuid> --expect-epoch <n> --ack ' + ACK + ' [--wait-ms 30000]',
    'node scripts/owner-maintenance.cjs --stop <descriptor> --request-id <uuid> --reason stop|panic --ack ' + ACK + ' [--wait-ms 30000]',
    'node scripts/owner-maintenance.cjs --result <descriptor> --request-id <original-uuid> [--wait-ms 30000]',
    'node scripts/owner-maintenance.cjs --jobs <descriptor>',
    'node scripts/owner-maintenance.cjs --job <descriptor> <jobId> [--log-offset 0 [--log-bytes 65536]]'],
    note: 'Use an explicit original-owner descriptor path. After hosted shutdown, status/result read the saved outcome only. Lost acknowledgement: query the SAME request ID; do not resubmit with a new ID.',
    requestIdExample: crypto.randomUUID(), admitted: false, deploymentReady: false };
  if (parsed.input.action === 'active-jobs') {
    try {
      const client = await connectOwnerMaintenance(parsed.descriptorPath);
      const reply = await client.request(parsed.input);
      if (reply.status === 'complete' && reply.activeJobs) return reply;
    } catch { /* A failed read cannot establish that the queue is empty. */ }
    return { status: 'unknown', code: 'OWNER_ACTIVE_JOBS_UNVERIFIED',
      admitted: false, deploymentReady: false, automaticReplay: false };
  }
  const { input, waitMs } = parsed;
  const deadline = waitMs > 0 ? process.hrtime.bigint() + BigInt(waitMs) * 1000000n : undefined;
  const requestOptions = { deadline };
  const readOnly = input.action === 'result';
  const diagnosticRead = readOnly || input.action === 'status';
  const unknown = (error, mayHaveCompleted = error.actionMayHaveCompleted === true) => ({
    status: 'unknown', operationId: input.operationId, actionMayHaveCompleted: !readOnly && mayHaveCompleted,
    code: 'OWNER_MAINTENANCE_UNVERIFIED', admitted: false, deploymentReady: false,
    ...(diagnosticRead ? { readDiagnostic: readDiagnostic(error) } : {}),
    ...(error.code === WAIT_EXPIRED ? { waitTimedOut: true } : {})
  });
  let client;
  try {
    client = await connectOwnerMaintenance(parsed.descriptorPath, { deadline, waitForReceipt: readOnly && deadline !== undefined });
  }
  catch (error) {
    if (!['stop', 'handoff'].includes(input.action) && !diagnosticRead) throw error;
    return unknown(error);
  }
  let result;
  try { result = await client.request(input, requestOptions); }
  catch (error) { result = unknown(error); }
  while (deadline !== undefined && ['pending', 'unknown'].includes(result.status)) {
    if (result.status === 'unknown' && !result.actionMayHaveCompleted) break;
    const left = deadline - process.hrtime.bigint();
    if (left <= 0n) return { ...result, waitTimedOut: true,
      ...(diagnosticRead ? { readDiagnostic: { stage: 'wait', reason: 'expired' } } : {}) };
    await new Promise(resolve => setTimeout(resolve, Math.min(50, Number((left + 999999n) / 1000000n))));
    try {
      const reply = await client.request({ action: 'result', operationId: input.operationId }, requestOptions);
      // After a lost ACK an absent ID does not prove the action was rejected.
      if (result.status === 'unknown' && reply.status === 'refused') {
        if (reply.code === 'OWNER_MAINTENANCE_UNKNOWN_OPERATION') continue;
        return result;
      }
      result = reply;
    } catch (error) {
      if (error.code === WAIT_EXPIRED) return { ...result, waitTimedOut: true,
        ...(diagnosticRead ? { readDiagnostic: readDiagnostic(error) } : {}) };
      return unknown(error, true);
    }
  }
  return readOnly && result.operationId === undefined ? { ...result, operationId: input.operationId } : result;
}
if (require.main === module) run(process.argv.slice(2)).then(value => {
  process.stdout.write(JSON.stringify(value) + '\n');
  if (['failed', 'refused', 'unknown'].includes(value.status) || value.ownerOutcome?.phase === 'unverified') process.exitCode = 2;
}).catch(() => { process.stderr.write('OWNER_MAINTENANCE_REFUSED: no verified local owner request was completed.\n'); process.exitCode = 2; });
module.exports = { run, options };
