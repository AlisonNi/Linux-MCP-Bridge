'use strict';
// Opt-in RK3588 hardware test job manager for private v2 MCP workspaces.
// Unifies V4L2, RKNN, and RGA logical device/scenario grants under one
// run_hardware_test / hw-* job contract and capability verification state
// machine (not_tested -> verified -> expired). Never opens real device nodes
// without an explicitly supplied opener.
const { createHash, randomUUID } = require('node:crypto');
const { z } = require('zod');
const { HardwareFixtureBroker } = require('./hardware-broker.cjs');
const { v4l2FixtureScenario } = require('./v4l2-fixture.cjs');
const { v4l2NodeSpecSchema, canonicalV4l2Identity, createV4l2BoundaryAdapter } = require('./v4l2-node.cjs');
const { rknnNodeSpecSchema, rknnScenarioSchema, canonicalRknnIdentity, runRknnInference } = require('./rknn-adapter.cjs');
const { rgaNodeSpecSchema, rgaScenarioSchema, canonicalRgaIdentity, runRgaTransform } = require('./rga-adapter.cjs');
const { LIMITS } = require('./jobs.cjs');

const HARDWARE_KINDS = Object.freeze(['v4l2', 'rknn', 'rga']);
const identifier = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}(?![\s\S])/);
const isoTimestamp = z.string().refine(value => {
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value;
}, 'INVALID_ISO_TIMESTAMP');

const hardwareDeviceSchema = z.object({
  id: identifier,
  lockGroup: identifier,
  kind: z.enum(HARDWARE_KINDS).optional(),
  v4l2: v4l2NodeSpecSchema.optional(),
  rknn: rknnNodeSpecSchema.optional(),
  rga: rgaNodeSpecSchema.optional()
}).strict().superRefine((device, ctx) => {
  const present = HARDWARE_KINDS.filter(k => device[k] !== undefined);
  if (present.length !== 1) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'EXACTLY_ONE_DEVICE_SPEC_REQUIRED' });
    return;
  }
  if (device.kind && device.kind !== present[0]) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'DEVICE_KIND_MISMATCH' });
  }
});

const hardwareScenarioSchema = z.object({
  id: identifier,
  capture: v4l2FixtureScenario.optional(),
  rknn: rknnScenarioSchema.optional(),
  rga: rgaScenarioSchema.optional(),
  srcPatternSeed: z.number().int().min(0).max(255).optional()
}).strict().superRefine((scenario, ctx) => {
  const present = [
    scenario.capture !== undefined ? 'v4l2' : null,
    scenario.rknn !== undefined ? 'rknn' : null,
    scenario.rga !== undefined ? 'rga' : null
  ].filter(Boolean);
  if (present.length !== 1) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'EXACTLY_ONE_SCENARIO_SPEC_REQUIRED' });
  }
  if (scenario.srcPatternSeed !== undefined && !scenario.rga) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'SRC_PATTERN_SEED_REQUIRES_RGA' });
  }
});

const hardwareGrantSchema = z.object({
  id: identifier,
  deviceId: identifier,
  scenarioId: identifier,
  expiresAt: isoTimestamp
}).strict();

const hardwareTestsSchema = z.object({
  execution: z.enum(['fixture', 'v4l2-real', 'rk3588-real']).default('fixture'),
  timeoutMs: z.number().int().min(100).max(10000).default(3000),
  cleanupMs: z.number().int().min(50).max(2000).default(1000),
  verificationTtlMs: z.number().int().min(50).max(3600000).default(300000),
  devices: z.array(hardwareDeviceSchema).min(1).max(16),
  scenarios: z.array(hardwareScenarioSchema).min(1).max(16),
  grants: z.array(hardwareGrantSchema).min(1).max(32)
}).strict();

function deviceKindOf(device) {
  return device.v4l2 ? 'v4l2' : device.rknn ? 'rknn' : 'rga';
}

function scenarioKindOf(scenario) {
  return scenario.capture ? 'v4l2' : scenario.rknn ? 'rknn' : 'rga';
}

function deviceIdentityOf(device, kind) {
  if (kind === 'v4l2') return canonicalV4l2Identity(device.v4l2);
  if (kind === 'rknn') return canonicalRknnIdentity(device.rknn);
  return canonicalRgaIdentity(device.rga);
}

function deviceNodeNameOf(device, kind) {
  return device[kind].nodeName;
}

function normalizeHardwareTests(value) {
  if (value === undefined) return null;
  const parsed = hardwareTestsSchema.safeParse(value);
  if (!parsed.success) throw new Error('CONFIG_INVALID: invalid hardwareTests');
  const data = parsed.data;
  const devices = new Map();
  const identityGroups = new Map();
  for (const raw of data.devices) {
    if (devices.has(raw.id)) throw new Error('CONFIG_INVALID: invalid hardwareTests');
    const kind = deviceKindOf(raw);
    const identity = deviceIdentityOf(raw, kind);
    if (identityGroups.has(identity) && identityGroups.get(identity) !== raw.lockGroup) {
      throw new Error('CONFIG_INVALID: invalid hardwareTests');
    }
    identityGroups.set(identity, raw.lockGroup);
    devices.set(raw.id, {
      id: raw.id,
      kind,
      lockGroup: raw.lockGroup,
      nodeName: deviceNodeNameOf(raw, kind),
      identity,
      ...(raw.v4l2 ? { v4l2: raw.v4l2 } : {}),
      ...(raw.rknn ? { rknn: raw.rknn } : {}),
      ...(raw.rga ? { rga: raw.rga } : {})
    });
  }
  const scenarios = new Map();
  for (const raw of data.scenarios) {
    if (scenarios.has(raw.id)) throw new Error('CONFIG_INVALID: invalid hardwareTests');
    const kind = scenarioKindOf(raw);
    scenarios.set(raw.id, { ...raw, kind });
  }
  const grantIds = new Set();
  for (const grant of data.grants) {
    const dev = devices.get(grant.deviceId);
    const sc = scenarios.get(grant.scenarioId);
    if (grantIds.has(grant.id) || !dev || !sc || dev.kind !== sc.kind) {
      throw new Error('CONFIG_INVALID: invalid hardwareTests');
    }
    grantIds.add(grant.id);
  }
  return {
    execution: data.execution,
    timeoutMs: data.timeoutMs,
    cleanupMs: data.cleanupMs,
    verificationTtlMs: data.verificationTtlMs,
    devices: [...devices.values()],
    scenarios: [...scenarios.values()],
    grants: data.grants
  };
}

const digest = text => createHash('sha256').update(text).digest('hex');
const policyDigest = (w, cfg) => digest(JSON.stringify([w.id, w.root, w.token, cfg]));

function createV4l2DeviceOpener({
  devRoot = '/dev',
  sysfsRoot = '/sys',
  statNode,
  openNode,
  queryCap,
  verifyFdClosed
} = {}) {
  return {
    createAdapter(cfg) {
      if (typeof openNode !== 'function') {
        throw Object.assign(new Error('HARDWARE_ADAPTER_UNAVAILABLE'), { code: 'HARDWARE_ADAPTER_UNAVAILABLE' });
      }
      const specsByDeviceId = new Map(
        cfg.devices.filter(d => d.kind === 'v4l2').map(device => [device.id, device.v4l2])
      );
      return createV4l2BoundaryAdapter({
        specsByDeviceId,
        devRoot,
        sysfsRoot,
        statNode,
        openNode,
        queryCap,
        verifyFdClosed
      });
    }
  };
}

function createRk3588AdapterFactory({ v4l2 = null, rknn = null, rga = null } = {}) {
  const v4l2Factory = v4l2 && typeof v4l2.createAdapter === 'function'
    ? v4l2
    : v4l2 ? createV4l2DeviceOpener(v4l2) : null;
  return {
    createAdapter(cfg, w) {
      if (!v4l2Factory) {
        throw Object.assign(new Error('HARDWARE_ADAPTER_UNAVAILABLE'), { code: 'HARDWARE_ADAPTER_UNAVAILABLE' });
      }
      return v4l2Factory.createAdapter(cfg, w);
    },
    rknn,
    rga
  };
}

function makeRgaPattern(scenario, seed = 7) {
  const bpp = scenario.src.pixelFormat === 'RGBA8888' ? 4 : 3;
  const buf = Buffer.alloc(scenario.src.width * scenario.src.height * bpp);
  for (let i = 0; i < buf.length; i++) buf[i] = (i * 19 + seed) & 0xff;
  return buf;
}

function mapBrokerStatus(state) {
  if (state === 'running') return 'running';
  if (state === 'stopping') return 'stopping';
  if (state === 'passed' || state === 'failed') return 'exited';
  return 'killed';
}

function emptyOutputViews() {
  return {
    output: '',
    outputTruncated: false,
    totalOutputChars: 0,
    outputHead: '',
    outputHeadTruncated: false,
    stdoutTail: '',
    stdoutTailTruncated: false,
    stderrTail: '',
    stderrTailTruncated: false,
    totalStdoutChars: 0,
    totalStderrChars: 0
  };
}

function formatHardwareJob(record, snap, runtimeInstanceId, { includeOutput = true } = {}) {
  const status = mapBrokerStatus(snap.state);
  const completed = snap.completed === true;
  const success = completed && snap.state === 'passed' && snap.cleanupVerified === true;
  const exitCode = !completed ? null : snap.state === 'passed' ? 0 : snap.state === 'failed' ? 1 : null;
  const endedAtMs = snap.endedAt ?? null;
  const elapsedMs = Math.max(0, (endedAtMs ?? Date.now()) - snap.startedAt);
  const base = {
    jobId: record.publicJobId,
    status,
    exitCode,
    signal: null,
    reason: completed ? (snap.reason ?? null) : null,
    elapsedMs,
    cwd: '.',
    executionMode: 'disabled',
    startedAt: new Date(snap.startedAt).toISOString(),
    endedAt: endedAtMs ? new Date(endedAtMs).toISOString() : null,
    completed,
    success,
    nextPollAfterMs: completed ? 0 : 100,
    outputIncluded: includeOutput,
    truncationScope: includeOutput ? 'response' : 'retained-buffer',
    outputBufferTruncated: false,
    outputHeadBufferTruncated: false,
    stdoutBufferTruncated: false,
    stderrBufferTruncated: false,
    sourceRuntimeInstanceId: runtimeInstanceId,
    kind: 'hardware',
    hardwareKind: record.hardwareKind,
    hardwareExecution: record.execution,
    grantId: record.grantId,
    deviceId: snap.deviceId,
    scenarioId: snap.scenarioId,
    hardwareState: snap.state,
    ...(completed ? { cleanupVerified: snap.cleanupVerified === true } : {}),
    ...(snap.interruption ? { interruption: snap.interruption } : {}),
    ...(snap.capture ? { capture: snap.capture } : {}),
    ...(snap.evidence ? { hardwareEvidence: snap.evidence } : {})
  };
  if (includeOutput) return { ...base, ...emptyOutputViews() };
  return {
    ...base,
    outputTruncated: false,
    outputHeadTruncated: false,
    stdoutTailTruncated: false,
    stderrTailTruncated: false,
    totalOutputChars: 0,
    totalStdoutChars: 0,
    totalStderrChars: 0
  };
}

class HardwareTestJobs {
  constructor(onEvent, { runtimeInstanceId, adapterFactory = null, beforeSpawn, now = Date.now } = {}) {
    this.onEvent = onEvent;
    this.runtimeInstanceId = runtimeInstanceId;
    this.adapterFactory = adapterFactory;
    this.beforeSpawn = beforeSpawn;
    this.now = now;
    this.workspaces = new Map();
    this.jobIndex = new Map();
  }

  #ensureWorkspace(w) {
    const cfg = w?.hardwareTests;
    if (!w?.enabled || w.publicReadOnly || !cfg) {
      throw new Error('PERMISSION_DENIED: hardware tests are not granted for this workspace');
    }
    const key = policyDigest(w, cfg);
    const existing = this.workspaces.get(w.id);
    if (existing && existing.key === key) return existing;
    if (existing) {
      this.#closeEntry(existing);
      this.workspaces.delete(w.id);
    }
    const entry = {
      key,
      workspaceId: w.id,
      cfg,
      execution: cfg.execution,
      v4l2Broker: null,
      jobs: new Map(),
      directJobs: new Map(),
      directRequests: new Map(),
      directLocks: new Map(),
      verifications: new Map() // kind -> { verifiedAt, expiresAt }
    };
    this.workspaces.set(w.id, entry);
    return entry;
  }

  #ensureV4l2Broker(entry, w) {
    if (entry.v4l2Broker) return entry.v4l2Broker;
    if (!this.adapterFactory || typeof this.adapterFactory.createAdapter !== 'function') {
      throw new Error('HARDWARE_ADAPTER_UNAVAILABLE: no authorized hardware adapter is attached');
    }
    const v4l2Devices = entry.cfg.devices.filter(d => d.kind === 'v4l2');
    const v4l2Scenarios = entry.cfg.scenarios.filter(s => s.kind === 'v4l2');
    const v4l2Grants = entry.cfg.grants.filter(g => v4l2Devices.some(d => d.id === g.deviceId));
    const adapter = this.adapterFactory.createAdapter(entry.cfg, w);
    entry.v4l2Broker = new HardwareFixtureBroker({
      devices: v4l2Devices.map(d => ({ id: d.id, identity: d.identity, lockGroup: d.lockGroup })),
      scenarios: v4l2Scenarios.map(s => ({ id: s.id, capture: s.capture })),
      grants: v4l2Grants.map(g => ({
        id: g.id,
        workspaceId: w.id,
        deviceId: g.deviceId,
        scenarioId: g.scenarioId,
        expiresAt: Date.parse(g.expiresAt)
      }))
    }, adapter, {
      timeoutMs: entry.cfg.timeoutMs,
      cleanupMs: entry.cfg.cleanupMs
    });
    return entry.v4l2Broker;
  }

  #markVerified(entry, kind, grantExpiresAt) {
    const at = this.now();
    const expiresAt = Math.min(grantExpiresAt, at + entry.cfg.verificationTtlMs);
    entry.verifications.set(kind, { verifiedAt: at, expiresAt });
  }

  #closeEntry(entry) {
    if (entry.v4l2Broker) void entry.v4l2Broker.close().catch(() => {});
    for (const job of entry.directJobs.values()) {
      if (!job.completed) job.controller.abort('BROKER_CLOSED');
    }
    for (const publicJobId of entry.jobs.keys()) this.jobIndex.delete(publicJobId);
  }

  #authorizedEntry(w, publicJobId) {
    const ref = this.jobIndex.get(publicJobId);
    if (!ref || ref.workspaceId !== w?.id || !w?.enabled || w.publicReadOnly || !w.hardwareTests) {
      throw new Error('JOB_NOT_FOUND');
    }
    const entry = this.workspaces.get(w.id);
    if (!entry || entry.key !== policyDigest(w, w.hardwareTests) || !entry.jobs.has(publicJobId)) {
      throw new Error('JOB_NOT_FOUND');
    }
    return { entry, ref };
  }

  #directSnapshot(job) {
    return structuredClone({
      jobId: job.id,
      deviceId: job.deviceId,
      scenarioId: job.scenarioId,
      startedAt: job.startedAt,
      deadline: job.deadline,
      state: job.state,
      completed: job.completed,
      ...(job.completed ? { reason: job.reason, endedAt: job.endedAt, cleanupVerified: job.cleanupVerified } : {}),
      ...(job.interruption ? { interruption: job.interruption } : {}),
      ...(job.evidence ? { evidence: job.evidence } : {})
    });
  }

  #submitDirect(entry, w, grant, device, scenario, idempotencyKey) {
    const opener = this.adapterFactory?.[device.kind];
    if (!opener || typeof opener.openNode !== 'function') {
      throw new Error('HARDWARE_ADAPTER_UNAVAILABLE: no authorized ' + device.kind + ' adapter is attached');
    }
    const grantExpiresAt = Date.parse(grant.expiresAt);
    if (this.now() >= grantExpiresAt) throw new Error('PERMISSION_DENIED');
    const reqKey = w.id + '/' + idempotencyKey;
    const prev = entry.directRequests.get(reqKey);
    if (prev) {
      if (prev.grantId !== grant.id) throw new Error('HARDWARE_REQUEST_CONFLICT');
      return { snap: this.#directSnapshot(prev), done: prev.done };
    }
    const lock = entry.directLocks.get(device.lockGroup);
    if (lock) throw new Error(lock.quarantined ? 'DEVICE_QUARANTINED' : 'DEVICE_BUSY');
    const startedAt = this.now();
    const deadline = Math.min(grantExpiresAt, startedAt + entry.cfg.timeoutMs);
    if (deadline <= startedAt) throw new Error('PERMISSION_DENIED');

    const job = {
      id: randomUUID(),
      grantId: grant.id,
      deviceId: device.id,
      scenarioId: scenario.id,
      kind: device.kind,
      startedAt,
      deadline,
      controller: new AbortController(),
      state: 'running',
      completed: false
    };
    entry.directJobs.set(job.id, job);
    entry.directRequests.set(reqKey, job);
    entry.directLocks.set(device.lockGroup, { jobId: job.id, quarantined: false });

    const run = async () => {
      const { signal } = job.controller;
      const onAbort = () => { if (!job.completed) job.state = 'stopping'; };
      signal.addEventListener('abort', onAbort, { once: true });
      const timer = setTimeout(() => job.controller.abort(
        job.deadline === grantExpiresAt ? 'GRANT_EXPIRED' : 'TIMEOUT'
      ), Math.max(0, job.deadline - this.now()));
      let res;
      try {
        if (device.kind === 'rknn') {
          res = await runRknnInference({
            spec: device.rknn,
            scenario: scenario.rknn,
            devRoot: opener.devRoot,
            sysfsRoot: opener.sysfsRoot,
            statNode: opener.statNode,
            statRuntime: opener.statRuntime,
            openNode: opener.openNode,
            verifyReleased: opener.verifyReleased,
            signal
          });
        } else {
          const srcBuffer = typeof opener.getSourceBuffer === 'function'
            ? opener.getSourceBuffer(scenario)
            : makeRgaPattern(scenario.rga, scenario.srcPatternSeed ?? 7);
          res = await runRgaTransform({
            spec: device.rga,
            scenario: scenario.rga,
            srcBuffer,
            devRoot: opener.devRoot,
            sysfsRoot: opener.sysfsRoot,
            statNode: opener.statNode,
            statRuntime: opener.statRuntime,
            openNode: opener.openNode,
            verifyReleased: opener.verifyReleased,
            signal
          });
        }
      } catch (error) {
        res = { state: 'failed', reason: error.code || error.message || 'HARDWARE_FAILED', cleanupVerified: true };
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
      }
      const interruption = signal.aborted ? String(signal.reason || 'CANCELLED') : undefined;
      if (res.cleanupVerified) entry.directLocks.delete(device.lockGroup);
      else entry.directLocks.get(device.lockGroup).quarantined = true;
      job.completed = true;
      job.cleanupVerified = res.cleanupVerified === true;
      job.state = !job.cleanupVerified ? 'unknown' : interruption ? 'interrupted' : res.state;
      job.reason = !job.cleanupVerified ? 'CLEANUP_UNVERIFIED' : interruption ?? res.reason ?? null;
      job.interruption = interruption;
      job.endedAt = this.now();
      if (job.state === 'passed' && res.evidence) {
        job.evidence = res.evidence;
        this.#markVerified(entry, device.kind, grantExpiresAt);
      }
    };
    job.done = run();
    return { snap: this.#directSnapshot(job), done: job.done };
  }

  async #waitForCompletion(entry, ref, waitMs) {
    if (ref.record.hardwareKind === 'v4l2') {
      if (!waitMs || waitMs <= 0) return entry.v4l2Broker.status(ref.workspaceId, ref.brokerJobId);
      let timer;
      try {
        await Promise.race([
          entry.v4l2Broker.result(ref.workspaceId, ref.brokerJobId).catch(() => {}),
          new Promise(resolve => { timer = setTimeout(resolve, waitMs); })
        ]);
      } finally { clearTimeout(timer); }
      return entry.v4l2Broker.status(ref.workspaceId, ref.brokerJobId);
    }
    const job = entry.directJobs.get(ref.brokerJobId);
    if (!job) throw new Error('JOB_NOT_FOUND');
    if (waitMs > 0 && !job.completed) {
      let timer;
      try {
        await Promise.race([
          job.done.catch(() => {}),
          new Promise(resolve => { timer = setTimeout(resolve, waitMs); })
        ]);
      } finally { clearTimeout(timer); }
    }
    return this.#directSnapshot(job);
  }

  async submit(w, args, active) {
    if (typeof this.beforeSpawn === 'function') this.beforeSpawn();
    const current = active ? await active() : w;
    const entry = this.#ensureWorkspace(current);
    const grant = entry.cfg.grants.find(g => g.id === args.grantId);
    if (!grant || grant.deviceId !== args.deviceId || grant.scenarioId !== args.scenarioId) {
      throw new Error('PERMISSION_DENIED');
    }
    const device = entry.cfg.devices.find(d => d.id === grant.deviceId);
    const scenario = entry.cfg.scenarios.find(s => s.id === grant.scenarioId);
    if (!device || !scenario) throw new Error('PERMISSION_DENIED');

    let snap;
    let completionPromise;
    if (device.kind === 'v4l2') {
      const broker = this.#ensureV4l2Broker(entry, current);
      try {
        snap = broker.submit(current.id, {
          grantId: args.grantId,
          deviceId: args.deviceId,
          scenarioId: args.scenarioId,
          idempotencyKey: args.idempotencyKey
        });
      } catch (error) {
        throw new Error(error.code || error.message || 'HARDWARE_ERROR');
      }
      completionPromise = broker.result(current.id, snap.jobId).then(done => {
        if (done.state === 'passed' && done.cleanupVerified === true) {
          this.#markVerified(entry, 'v4l2', Date.parse(grant.expiresAt));
        }
        return done;
      });
    } else {
      const started = this.#submitDirect(entry, current, grant, device, scenario, args.idempotencyKey);
      snap = started.snap;
      completionPromise = started.done.then(() => this.#directSnapshot(entry.directJobs.get(snap.jobId)));
    }

    const publicJobId = 'hw-' + snap.jobId;
    let record = entry.jobs.get(publicJobId);
    if (!record) {
      record = {
        publicJobId,
        brokerJobId: snap.jobId,
        workspaceId: current.id,
        grantId: args.grantId,
        hardwareKind: device.kind,
        execution: entry.execution
      };
      entry.jobs.set(publicJobId, record);
      this.jobIndex.set(publicJobId, { workspaceId: current.id, brokerJobId: snap.jobId, record });
      this.onEvent?.('hardware.started', { id: publicJobId, workspaceId: current.id });
      completionPromise.then(done => {
        this.onEvent?.('hardware.finished', {
          id: publicJobId,
          workspaceId: current.id,
          outcome: done.state,
          reason: done.reason ?? null
        });
      }).catch(() => {});
    }
    const ref = this.jobIndex.get(publicJobId);
    if (args.waitMs > 0) {
      snap = await this.#waitForCompletion(entry, ref, args.waitMs);
    }
    if (active) {
      const latest = await active();
      this.#authorizedEntry(latest, publicJobId);
    }
    return formatHardwareJob(record, snap, this.runtimeInstanceId, { includeOutput: true });
  }

  async output(w, publicJobId, { waitMs = 0 } = {}, active) {
    const { entry, ref } = this.#authorizedEntry(w, publicJobId);
    let snap;
    try {
      snap = await this.#waitForCompletion(entry, ref, waitMs);
    } catch (error) {
      throw new Error(error.code || error.message || 'JOB_NOT_FOUND');
    }
    if (active) {
      const latest = await active();
      this.#authorizedEntry(latest, publicJobId);
    }
    return formatHardwareJob(ref.record, snap, this.runtimeInstanceId, { includeOutput: true });
  }

  cancel(w, publicJobId) {
    const { entry, ref } = this.#authorizedEntry(w, publicJobId);
    if (ref.record.hardwareKind === 'v4l2') {
      let snap;
      try { snap = entry.v4l2Broker.cancel(w.id, ref.brokerJobId); }
      catch (error) { throw new Error(error.code || error.message || 'JOB_NOT_FOUND'); }
      return { jobId: publicJobId, cancelRequested: !snap.completed, status: mapBrokerStatus(snap.state) };
    }
    const job = entry.directJobs.get(ref.brokerJobId);
    if (!job) throw new Error('JOB_NOT_FOUND');
    const wasActive = !job.completed;
    if (wasActive) job.controller.abort('CANCELLED');
    return { jobId: publicJobId, cancelRequested: wasActive, status: mapBrokerStatus(job.state) };
  }

  list(w) {
    if (!w?.enabled || w.publicReadOnly || !w.hardwareTests) return [];
    const entry = this.workspaces.get(w.id);
    if (!entry || entry.key !== policyDigest(w, w.hardwareTests)) return [];
    const items = [];
    for (const [, record] of entry.jobs) {
      try {
        const snap = record.hardwareKind === 'v4l2'
          ? entry.v4l2Broker.status(w.id, record.brokerJobId)
          : this.#directSnapshot(entry.directJobs.get(record.brokerJobId));
        items.push(formatHardwareJob(record, snap, this.runtimeInstanceId, { includeOutput: false }));
      } catch { /* Expired or revoked grant hides its jobs. */ }
    }
    return items;
  }

  capabilities(w) {
    const cfg = w?.hardwareTests;
    if (!w?.enabled || w.publicReadOnly || !cfg) return [];
    const now = this.now();
    const entry = this.workspaces.get(w.id);
    const activeEntry = entry && entry.key === policyDigest(w, cfg) ? entry : null;
    const devicesById = new Map(cfg.devices.map(d => [d.id, d]));
    return HARDWARE_KINDS.map(kind => {
      const hasGrant = cfg.grants.some(g => devicesById.get(g.deviceId)?.kind === kind && Date.parse(g.expiresAt) > now);
      const record = activeEntry?.verifications.get(kind);
      const verification = !record ? 'not_tested' : now >= record.expiresAt ? 'expired' : 'verified';
      return {
        id: 'hardware.' + kind,
        support: 'supported',
        access: hasGrant ? 'allowed' : 'denied',
        verification
      };
    });
  }

  hasRunning() {
    for (const entry of this.workspaces.values()) {
      for (const record of entry.jobs.values()) {
        try {
          const snap = record.hardwareKind === 'v4l2'
            ? entry.v4l2Broker.status(record.workspaceId, record.brokerJobId)
            : entry.directJobs.get(record.brokerJobId);
          if (snap && !snap.completed) return true;
        } catch { /* ignore */ }
      }
    }
    return false;
  }

  async enforce(workspaces) {
    const closing = [];
    for (const [workspaceId, entry] of [...this.workspaces.entries()]) {
      const w = workspaces?.find(item => item.id === workspaceId);
      const valid = w && w.enabled && !w.publicReadOnly && w.hardwareTests &&
        policyDigest(w, w.hardwareTests) === entry.key;
      if (!valid) {
        this.workspaces.delete(workspaceId);
        this.#closeEntry(entry);
        if (entry.v4l2Broker) closing.push(entry.v4l2Broker.close().catch(() => {}));
        for (const job of entry.directJobs.values()) closing.push(job.done.catch(() => {}));
      }
    }
    await Promise.all(closing);
  }

  async close() {
    const all = [...this.workspaces.values()];
    this.workspaces.clear();
    this.jobIndex.clear();
    const closing = [];
    for (const entry of all) {
      if (entry.v4l2Broker) closing.push(entry.v4l2Broker.close().catch(() => {}));
      for (const job of entry.directJobs.values()) {
        if (!job.completed) job.controller.abort('BROKER_CLOSED');
        closing.push(job.done.catch(() => {}));
      }
    }
    await Promise.all(closing);
  }
}

const hardwareTestInput = {
  grantId: identifier,
  deviceId: identifier,
  scenarioId: identifier,
  idempotencyKey: identifier,
  waitMs: z.number().int().min(0).max(LIMITS.maxWaitMs).default(0)
};

module.exports = {
  HARDWARE_KINDS,
  normalizeHardwareTests,
  createV4l2DeviceOpener,
  createRk3588AdapterFactory,
  HardwareTestJobs,
  hardwareTestInput
};
