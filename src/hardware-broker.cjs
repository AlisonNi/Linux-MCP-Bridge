'use strict';
// Fixture-only broker. A future transport must authenticate the caller and
// supply its workspace binding. This module owns no sockets or device nodes.
const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const { v4l2FixtureScenario, verifyFixtureFrames } = require('./v4l2-fixture.cjs');

const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}(?![\s\S])/);
const policySchema = z.object({
  devices: z.array(z.object({ id, identity: id, lockGroup: id }).strict()).min(1).max(16),
  scenarios: z.array(z.object({ id, capture: v4l2FixtureScenario }).strict()).min(1).max(16),
  grants: z.array(z.object({ id, workspaceId: id, deviceId: id, scenarioId: id,
    expiresAt: z.number().int().positive().max(8640000000000000) }).strict()).max(32)
}).strict();
const requestSchema = z.object({ grantId: id, deviceId: id, scenarioId: id, idempotencyKey: id }).strict();
const failures = new Set(['DEVICE_CHANGED', 'FORMAT_MISMATCH', 'FRAME_INVALID', 'FRAME_MISMATCH']);
const refuse = code => { throw Object.assign(new Error(code), { code }); };

function index(rows) {
  const records = new Map(rows.map(row => [row.id, row]));
  if (records.size !== rows.length) refuse('BROKER_POLICY_INVALID');
  return records;
}

class HardwareFixtureBroker {
  #devices;
  #scenarios;
  #grants;
  #adapter;
  #jobs = new Map();
  #requests = new Map();
  #locks = new Map();
  #revoked = new Set();
  #closed = false;
  #limits;
  #journal;

  constructor(policy, fixtureAdapter, { timeoutMs = 3000, cleanupMs = 1000, maxJobs = 64, journal } = {}) {
    const parsed = policySchema.safeParse(policy);
    if (!parsed.success || typeof fixtureAdapter?.open !== 'function' ||
        !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000 ||
        !Number.isInteger(cleanupMs) || cleanupMs < 1 || cleanupMs > 2000 ||
        !Number.isInteger(maxJobs) || maxJobs < 1 || maxJobs > 128) refuse('BROKER_POLICY_INVALID');
    this.#devices = index(parsed.data.devices);
    this.#scenarios = index(parsed.data.scenarios);
    this.#grants = index(parsed.data.grants);
    const groups = new Map();
    for (const device of this.#devices.values()) {
      if (groups.has(device.identity) && groups.get(device.identity) !== device.lockGroup) refuse('BROKER_POLICY_INVALID');
      groups.set(device.identity, device.lockGroup);
    }
    for (const grant of this.#grants.values())
      if (!this.#devices.has(grant.deviceId) || !this.#scenarios.has(grant.scenarioId)) refuse('BROKER_POLICY_INVALID');
    this.#adapter = fixtureAdapter;
    this.#limits = { timeoutMs, cleanupMs, maxJobs };
    this.#journal = journal;
  }

  #allowed(workspaceId, grant) {
    return !!grant && grant.workspaceId === workspaceId && !this.#revoked.has(grant.id) && Date.now() < grant.expiresAt;
  }

  submit(workspaceId, input) {
    if (this.#closed) refuse('BROKER_CLOSED');
    const parsed = requestSchema.safeParse(input);
    if (!parsed.success) refuse('INVALID_ARGUMENT');
    const { grantId, deviceId, scenarioId, idempotencyKey } = parsed.data;
    const grant = this.#grants.get(grantId);
    if (!this.#allowed(workspaceId, grant) || grant.deviceId !== deviceId || grant.scenarioId !== scenarioId)
      refuse('PERMISSION_DENIED');
    const key = workspaceId + '/' + idempotencyKey;
    const previous = this.#requests.get(key);
    if (previous) {
      if (previous.grantId !== grantId) refuse('HARDWARE_REQUEST_CONFLICT');
      return this.#snapshot(previous);
    }
    if (this.#jobs.size >= this.#limits.maxJobs) refuse('HARDWARE_CAPACITY');
    const device = this.#devices.get(deviceId);
    const lock = this.#locks.get(device.lockGroup);
    if (lock) refuse(lock.quarantined ? 'DEVICE_QUARANTINED' : 'DEVICE_BUSY');
    const startedAt = Date.now();
    const deadline = Math.min(grant.expiresAt, startedAt + this.#limits.timeoutMs);
    if (deadline <= startedAt) refuse('PERMISSION_DENIED');
    const job = { id: randomUUID(), grantId, deviceId, scenarioId, startedAt, deadline,
      controller: new AbortController(), state: 'running', completed: false };
    this.#journal?.claim({ key, lockGroup: device.lockGroup, jobId: job.id });
    this.#jobs.set(job.id, job);
    this.#requests.set(key, job);
    this.#locks.set(device.lockGroup, { jobId: job.id, quarantined: false });
    job.done = this.#execute(job, device, this.#scenarios.get(scenarioId).capture, grant);
    return this.#snapshot(job);
  }

  async #execute(job, device, capture, grant) {
    const { signal } = job.controller;
    const aborted = Promise.withResolvers();
    const onAbort = () => { job.state = 'stopping'; aborted.resolve(); };
    signal.addEventListener('abort', onAbort, { once: true });
    const deadlineTimer = setTimeout(() => job.controller.abort(job.deadline === grant.expiresAt ? 'GRANT_EXPIRED' : 'TIMEOUT'),
      Math.max(0, job.deadline - Date.now()));
    const work = this.#capture(device, capture, signal);
    let cleanupTimer;
    let result;
    try {
      result = await Promise.race([work, aborted.promise]);
      if (!result) {
        result = await Promise.race([work, new Promise(resolve => {
          cleanupTimer = setTimeout(() => resolve({ cleanupVerified: false }), this.#limits.cleanupMs);
        })]);
      }
    } finally {
      clearTimeout(deadlineTimer);
      clearTimeout(cleanupTimer);
      signal.removeEventListener('abort', onAbort);
    }
    // A delayed timer must not turn work after the original deadline into pass.
    const interruption = signal.reason ?? (Date.now() >= job.deadline ?
      (job.deadline === grant.expiresAt ? 'GRANT_EXPIRED' : 'TIMEOUT') : undefined);
    if (result.cleanupVerified && this.#journal) {
      try { this.#journal.release(job.id); }
      catch { result.cleanupVerified = false; }
    }
    if (result.cleanupVerified) this.#locks.delete(device.lockGroup);
    else this.#locks.get(device.lockGroup).quarantined = true;
    job.completed = true;
    job.state = result.cleanupVerified ? (interruption ? 'interrupted' : result.error ? 'failed' : 'passed') : 'unknown';
    job.reason = result.cleanupVerified ? interruption ?? result.error ?? null : 'CLEANUP_UNVERIFIED';
    job.interruption = interruption;
    job.endedAt = Date.now();
    job.cleanupVerified = result.cleanupVerified;
    if (job.state === 'passed') job.capture = result.capture;
  }

  async #capture(device, scenario, signal) {
    let handle, capture, error, cleanupVerified = false;
    try {
      signal.throwIfAborted();
      handle = await this.#adapter.open(Object.freeze({ ...device }), signal);
      signal.throwIfAborted();
      if (!handle || handle.identity !== device.identity) refuse('DEVICE_CHANGED');
      capture = await verifyFixtureFrames(handle, scenario, signal);
    } catch (cause) {
      error = failures.has(cause?.message) ? cause.message : 'FIXTURE_ADAPTER_FAILED';
    } finally {
      // An adapter that throws or never returns a handle may have acquired a
      // resource. Only an explicit release confirmation permits reuse.
      if (handle) {
        try { cleanupVerified = await handle.close() === true; }
        catch { cleanupVerified = false; }
      }
    }
    return { cleanupVerified, capture, error };
  }

  #owned(workspaceId, jobId) {
    const job = this.#jobs.get(jobId);
    if (!job || !this.#allowed(workspaceId, this.#grants.get(job.grantId))) refuse('JOB_NOT_FOUND');
    return job;
  }

  #snapshot(job) {
    return structuredClone({ jobId: job.id, execution: 'fixture', deviceId: job.deviceId, scenarioId: job.scenarioId,
      startedAt: job.startedAt, deadline: job.deadline, state: job.state, completed: job.completed,
      ...(job.completed ? { reason: job.reason, endedAt: job.endedAt, cleanupVerified: job.cleanupVerified } : {}),
      ...(job.interruption ? { interruption: job.interruption } : {}),
      ...(job.capture ? { capture: job.capture } : {}) });
  }

  status(workspaceId, jobId) { return this.#snapshot(this.#owned(workspaceId, jobId)); }

  cancel(workspaceId, jobId) {
    const job = this.#owned(workspaceId, jobId);
    if (!job.completed) job.controller.abort('CANCELLED');
    return this.#snapshot(job);
  }

  async result(workspaceId, jobId) {
    await this.#owned(workspaceId, jobId).done;
    return this.status(workspaceId, jobId);
  }

  async revoke(grantId) {
    if (!this.#grants.has(grantId)) refuse('GRANT_NOT_FOUND');
    this.#revoked.add(grantId);
    const active = [...this.#jobs.values()].filter(job => job.grantId === grantId && !job.completed);
    for (const job of active) job.controller.abort('GRANT_REVOKED');
    await Promise.all(active.map(job => job.done));
    return active.map(job => this.#snapshot(job));
  }

  async close() {
    this.#closed = true;
    const active = [...this.#jobs.values()].filter(job => !job.completed);
    for (const job of active) job.controller.abort('BROKER_CLOSED');
    await Promise.all(active.map(job => job.done));
  }
}

module.exports = { HardwareFixtureBroker };
