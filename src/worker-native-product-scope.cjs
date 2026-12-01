'use strict';
// Explicit native-product policy. A private manifest is evidence, never a permit.
const path = require('node:path'), crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const { z } = require('zod');
const { readPrivate, writePrivate, hash, key, live } = require('./worker-product-scope.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const { sampleClock, createActivationAnchor, parseSystemdDurationUs: duration } = require('./worker-activation.cjs');
const FILE = 'native-product-v1.json';
const capabilities = new WeakMap();
const fail = () => { throw new Error('WORKER_NATIVE_PRODUCT_SCOPE_UNVERIFIED'); };
// The private manifest declares the cleanup budgets once. The submitter, the
// activation verifier, terminal execution and owner observation all consume them.
const DEFAULT_NATIVE_POLICY = Object.freeze({ cleanupMs: 60000, guardStartupSlackMs: 5000, observationMs: 70000 });
// W6 / scripts/c3b-window-plan.cjs LIMIT_SECONDS. This is an absolute CAP on the
// explicit native-product failure-cleanup path, never an extension of T or of the
// cleanup/observation budgets above. Only prepareNativeTerminalExecution uses it.
const NATIVE_ACCEPTANCE_WINDOW_MS = 51000;
function nativeProductPolicy(value) {
  const { cleanupMs, guardStartupSlackMs, observationMs } = value || {};
  if (!Number.isSafeInteger(cleanupMs) || cleanupMs <= 0 || cleanupMs > DEFAULT_NATIVE_POLICY.cleanupMs ||
      !Number.isSafeInteger(guardStartupSlackMs) || guardStartupSlackMs < 0 || guardStartupSlackMs > DEFAULT_NATIVE_POLICY.guardStartupSlackMs ||
      !Number.isSafeInteger(observationMs) || observationMs < cleanupMs || observationMs > DEFAULT_NATIVE_POLICY.observationMs) fail();
  return Object.freeze({ cleanupMs, guardStartupSlackMs, observationMs });
}
const schema = z.object({ version: z.literal(1), mode: z.literal('native-product-v1'),
  contextHash: z.string().regex(/^[a-f0-9]{64}$/), launchHash: z.string().regex(/^[a-f0-9]{64}$/),
  generations: z.object({ worker: z.string().uuid(), controller: z.string().uuid(), guard: z.string().uuid() }).strict(),
  capabilityHash: z.string().regex(/^[a-f0-9]{64}$/), transportDirectory: z.string(),
  cleanupMs: z.literal(60000), guardStartupSlackMs: z.literal(5000), observationMs: z.literal(70000) }).strict();
async function readNativeProductEvidence(registry) {
  await registry.check();
  const value = schema.parse(await readPrivate(registry.directory, FILE));
  const owner = await registry.read('launch-owner.json'), status = await registry.read('launch-status.json');
  if (value.contextHash !== hash(registry.context) || value.launchHash !== hash(owner) ||
      !same(value.generations, status?.generations) || status.launchId !== owner?.launchId ||
      !path.isAbsolute(value.transportDirectory) || path.normalize(value.transportDirectory) !== value.transportDirectory) fail();
  return { manifest: value, owner: owner.owner };
}
async function readNativeProduct(registry) {
  const { manifest, owner } = await readNativeProductEvidence(registry);
  await live(owner);
  return manifest;
}
async function issueNativeProduct(registry, transportDirectory, secret) {
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) fail();
  if (typeof transportDirectory !== 'string' || !path.isAbsolute(transportDirectory) || path.normalize(transportDirectory) !== transportDirectory) fail();
  // Fail before writing the immutable manifest: the guard can only load a
  // prebuilt, receipt-verified transport from this private directory.
  await require('./ready-transport.cjs').verifyReadyTransportArtifacts(transportDirectory);
  const owner = await registry.read('launch-owner.json'), status = await registry.read('launch-status.json');
  if (!same(key(await processIdentity()), owner?.owner) || status?.phase !== 'starting') fail();
  const value = { version: 1, mode: 'native-product-v1', contextHash: hash(registry.context), launchHash: hash(owner),
    generations: status.generations, capabilityHash: crypto.createHash('sha256').update(secret).digest('hex'),
    transportDirectory, cleanupMs: 60000, guardStartupSlackMs: 5000, observationMs: 70000 };
  schema.parse(value); await writePrivate(registry.directory, FILE, value, { once: true });
  const permit = Object.freeze({}); capabilities.set(permit, { registry, value }); return permit;
}
async function verifyNativeProductPermit(registry, permit) {
  const entry = capabilities.get(permit);
  if (!entry || entry.registry !== registry || !same(await readNativeProduct(registry), entry.value)) fail();
  const owner = await registry.read('launch-owner.json');
  if (!same(key(await processIdentity()), owner.owner)) fail(); return entry.value;
}
// This verifier has a separate native-only cleanup contract. Ordinary activation remains strict-T.
function nativeActivationVerifier({ anchor, context, policy = DEFAULT_NATIVE_POLICY }) {
  if (!same(createActivationAnchor(context, anchor), anchor)) fail();
  const limits = nativeProductPolicy(policy), cleanupUs = BigInt(limits.cleanupMs) * 1000n,
    slackUs = BigInt(limits.guardStartupSlackMs) * 1000n, observeUs = BigInt(limits.observationMs - limits.guardStartupSlackMs) * 1000n;
  const T = Date.parse(context.deadline), monoT = BigInt(anchor.monotonicUs) + BigInt(T - anchor.wallMs) * 1000n;
  let poisoned = false, previous = { wallMs: anchor.wallMs, monotonicUs: anchor.monotonicUs };
  return ({ role, phase = 'running', unit, sample = sampleClock(), cleanup = false }) => {
    if (poisoned || !Number.isSafeInteger(sample?.wallMs) || !/^\d{1,20}$/.test(sample?.monotonicUs || '')) { poisoned = true; fail(); }
    const now = BigInt(sample.monotonicUs);
    if (sample.wallMs < previous.wallMs || now < BigInt(previous.monotonicUs)) { poisoned = true; fail(); } previous = { ...sample };
    if (sample.wallMs >= T + (cleanup ? limits.cleanupMs : 0) || now >= monoT + (cleanup ? cleanupUs : 0n)) fail();
    const start = BigInt(unit.InactiveExitTimestampMonotonic), active = BigInt(unit.ActiveEnterTimestampMonotonic);
    if (start <= 0n || start > now || active > now || active && active < start) fail();
    if (role === 'guard') {
      if (unit.Type !== 'notify' || unit.NotifyAccess !== 'main' || duration(unit.RuntimeMaxUSec) !== cleanupUs ||
          start + duration(unit.TimeoutStartUSec) > monoT + slackUs) fail();
    } else if (!['controller', 'worker'].includes(role) || unit.Type !== 'exec' || unit.NotifyAccess !== 'none' ||
        active + duration(unit.RuntimeMaxUSec) > monoT + (role === 'controller' ? cleanupUs : 0n)) fail();
    if (phase === 'standby' ? role !== 'guard' || unit.ActiveState !== 'activating' || unit.SubState !== 'start' || active !== 0n :
        phase !== 'running' || unit.ActiveState !== 'active' || unit.SubState !== 'running' || active === 0n ||
          role === 'guard' && active + duration(unit.RuntimeMaxUSec) > monoT + observeUs) fail();
    return { phaseVerified: true, readinessVerified: false, role, phase, deadline: context.deadline, deploymentReady: false, evidence: 'native-product-timing-snapshot' };
  };
}
module.exports = { FILE, DEFAULT_NATIVE_POLICY, NATIVE_ACCEPTANCE_WINDOW_MS, nativeProductPolicy, readNativeProduct, readNativeProductEvidence, issueNativeProduct, verifyNativeProductPermit, nativeActivationVerifier };
