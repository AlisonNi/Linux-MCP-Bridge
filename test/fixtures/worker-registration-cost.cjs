'use strict';
// Local diagnostic fixture only. Nothing in src/ imports this module.
const { performance } = require('node:perf_hooks');
const GROUPS = ['state', 'ledger', 'owner', 'request', 'record', 'config', 'proc', 'root', 'other'];
const OPS = ['open', 'stat', 'read', 'close', 'path'];
const SPANS = ['scope.validate', 'state.validate', 'entry.scope', 'registry.check', 'registry.read', 'config.load', 'process.identity'];
const LEGACY_LABELS = Object.freeze([...SPANS, ...GROUPS.flatMap(g => OPS.map(op => g + '.' + op))]);
const PROC_LABELS = Object.freeze(['proc.boot.read', 'proc.stat.read', 'proc.status.read']);
const LABELS = Object.freeze([...LEGACY_LABELS, ...PROC_LABELS]);
let installedProbe = false;
const LIMIT = 65535, MAX_US = 60000000, MAX_TOTAL_US = 600000000, MAX_BYTES = 12288;
const keys = (v, list) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).sort().join(',') === list.split(',').sort().join(',');
const bounded = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
function createCostRecorder(role, clock = () => performance.now()) {
  if (!['controller', 'guard'].includes(role) || typeof clock !== 'function') throw new Error('COST_OPTIONS_INVALID');
  let active = false, used = false, saturated = false, origin = 0, last = 0, frozen = null;
  const metrics = Object.fromEntries(LABELS.map(k => [k, { calls: 0, failed: 0, inFlight: 0, totalUs: 0, maxUs: 0 }]));
  function now() { try { const n = clock(); if (Number.isFinite(n)) last = Math.max(last, n); } catch {} return last; }
  function snapshot() {
    if (frozen) return frozen;
    return Object.freeze({ version: 2, role, inclusive: true, saturated,
      elapsedUs: Math.min(MAX_US, Math.max(0, Math.floor((now() - origin) * 1000))),
      metrics: Object.freeze(Object.fromEntries(LABELS.map(k => [k, Object.freeze({ ...metrics[k] })]))) });
  }
  return Object.freeze({
    get active() { return active; },
    start() { if (used) throw new Error('COST_ALREADY_STARTED'); used = active = true; origin = now(); },
    saturate() { saturated = true; },
    snapshot,
    stop() { if (!frozen) frozen = snapshot(); active = false; return frozen; },
    async measure(label, operation) {
      // Fixed names only; private arguments/results/errors never enter a record.
      if (!LABELS.includes(label)) return operation();
      if (!active) return operation();
      const row = metrics[label];
      if (row.calls === LIMIT) { saturated = true; return operation(); }
      row.calls++; row.inFlight++; const start = now();
      try { return await operation(); } catch (e) { row.failed++; throw e; }
      finally {
        row.inFlight--;
        const us = Math.min(MAX_US, Math.max(0, Math.floor((now() - start) * 1000)));
        if (row.totalUs + us > MAX_TOTAL_US) saturated = true;
        row.totalUs = Math.min(MAX_TOTAL_US, row.totalUs + us); row.maxUs = Math.max(row.maxUs, us);
      }
    }
  });
}
function parseCostSnapshot(value) {
  try {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_BYTES) return null;
    value = JSON.parse(text);
    if (!keys(value, 'version,role,inclusive,saturated,elapsedUs,metrics') || ![1, 2].includes(value.version) ||
        !['controller', 'guard'].includes(value.role) || value.inclusive !== true || typeof value.saturated !== 'boolean' ||
        !bounded(value.elapsedUs, MAX_US)) return null;
    const labels = value.version === 1 ? LEGACY_LABELS : LABELS;
    if (!keys(value.metrics, labels.join(','))) return null;
    const metrics = {};
    for (const label of labels) {
      const row = value.metrics[label];
      if (!keys(row, 'calls,failed,inFlight,totalUs,maxUs') || !bounded(row.calls, LIMIT) ||
          !bounded(row.failed, row.calls) || !bounded(row.inFlight, row.calls) ||
          !bounded(row.totalUs, MAX_TOTAL_US) || !bounded(row.maxUs, Math.min(MAX_US, row.totalUs)) ||
          row.failed + row.inFlight > row.calls || row.calls === 0 && row.totalUs !== 0) return null;
      metrics[label] = Object.freeze({ ...row });
    }
    const out = { version: value.version, role: value.role, inclusive: true, saturated: value.saturated, elapsedUs: value.elapsedUs,
      metrics: Object.freeze(metrics) };
    if (Buffer.byteLength(JSON.stringify(out)) > MAX_BYTES) return null;
    return Object.freeze(out);
  } catch { return null; }
}
function installCostProbe({ directory, root, role, recorder = createCostRecorder(role) }) {
  const fs = require('node:fs/promises'), path = require('node:path');
  if (!path.isAbsolute(directory) || !path.isAbsolute(root)) throw new Error('COST_OPTIONS_INVALID');
  if (installedProbe) throw new Error('COST_PROBE_ALREADY_INSTALLED');
  const restores = [], handled = new WeakSet(), handles = new Map(); let restored = false;
  installedProbe = true;
  const files = { 'launch-status.json': 'state', 'ledger.json': 'ledger', 'launch-owner.json': 'owner',
    'prototype.json': 'config', 'native-registration-request.json': 'record',
    'native-controller-request.json': 'request', 'native-guard-request.json': 'request' };
  const group = file => typeof file !== 'string' ? 'other' : file.startsWith('/proc/') ? 'proc' :
    file === root ? 'root' : path.dirname(file) === directory ? files[path.basename(file)] || 'other' : 'other';
  function patch(object, name, replacement) {
    const original = object[name]; object[name] = replacement(original);
    const installed = object[name]; restores.push(() => { if (object[name] === installed) object[name] = original; });
  }
  function timed(object, name, label) {
    patch(object, name, original => function(...args) {
      if (!recorder.active) return Reflect.apply(original, this, args);
      return recorder.measure(typeof label === 'function' ? label(args) : label, () => Reflect.apply(original, this, args));
    });
  }
  function handle(h, category) {
    if (handled.has(h)) return h;
    if (handles.size >= 256) { recorder.saturate(); return h; }
    handled.add(h); const originals = {}, wrapped = {};
    function release() {
      for (const key of Object.keys(originals)) if (h[key] === wrapped[key]) h[key] = originals[key];
      handles.delete(h);
    }
    handles.set(h, release);
    for (const key of ['stat', 'read', 'close']) {
      originals[key] = h[key];
      wrapped[key] = function(...args) {
        const operation = () => Reflect.apply(originals[key], this, args);
        try {
          const value = recorder.active ? recorder.measure(category + '.' + key, operation) : operation();
          return key === 'close' ? Promise.resolve(value).finally(release) : value;
        } catch (e) { if (key === 'close') release(); throw e; }
      };
      h[key] = wrapped[key];
    }
    return h;
  }
  function restore() {
    if (restored) return; restored = true; recorder.stop();
    for (const release of [...handles.values()]) release();
    for (const undo of restores.reverse()) undo();
    installedProbe = false;
  }
  try {
    // Patch only in this dedicated fixture process; restore never closes a caller's fd.
    for (const name of ['lstat', 'realpath']) timed(fs, name, a => group(a[0]) + '.path');
    const textRead = (file, operation) => {
      const category = group(file);
      const detail = file === '/proc/sys/kernel/random/boot_id' ? 'proc.boot.read' :
        typeof file === 'string' && /^\/proc\/\d+\/stat$/.test(file) ? 'proc.stat.read' :
        typeof file === 'string' && /^\/proc\/\d+\/status$/.test(file) ? 'proc.status.read' : null;
      return recorder.measure(category + '.read', () => detail ? recorder.measure(detail, operation) : operation());
    };
    patch(fs, 'readFile', original => function(...args) {
      return recorder.active ? textRead(args[0], () => Reflect.apply(original, this, args)) : Reflect.apply(original, this, args);
    });
    // Install before loading roles that capture this function. Native callback
    // I/O stays unpatched: one logical read includes open, EOF and close.
    patch(require('../../src/worker-proc.cjs'), 'readProcText', original => function(...args) {
      return recorder.active ? textRead(args[0], () => Reflect.apply(original, this, args)) : Reflect.apply(original, this, args);
    });
    patch(fs, 'open', original => function(...args) {
      if (!recorder.active) return Reflect.apply(original, this, args);
      const category = group(args[0]);
      return recorder.measure(category + '.open', async () => handle(await Reflect.apply(original, this, args), category));
    });
    const instances = require('../../src/worker-instances.cjs');
    patch(instances, 'openInstanceRegistry', original => async function(...args) {
      const registry = await Reflect.apply(original, this, args);
      timed(registry, 'check', 'registry.check'); timed(registry, 'read', 'registry.read'); return registry;
    });
    const state = require('../../src/worker-registration-state.cjs'), ledger = require('../../src/worker-registration-ledger.cjs');
    for (const [module, factory, label] of [[state, 'createPausedStateReader', 'scope.validate'], [ledger, 'createPausedLedgerReader', 'state.validate']]) {
      patch(module, factory, original => function(options) {
        if (typeof options?.validate !== 'function') return Reflect.apply(original, this, [options]);
        const validate = options.validate;
        // Keep the exact genuine frozen reader and budget; only time its existing callback.
        return Reflect.apply(original, this, [{ ...options, validate: (...args) => recorder.active ? recorder.measure(label, () => validate(...args)) : validate(...args) }]);
      });
    }
    timed(require('../../src/worker-submission.cjs'), 'nativeLaunchScope', 'entry.scope');
    const prototype = require('../../src/worker-prototype.cjs');
    timed(prototype, 'loadPrototype', 'config.load'); timed(prototype, 'processIdentity', 'process.identity');
    return Object.freeze({ recorder, restore });
  } catch (e) { restore(); throw e; }
}
function connectCostProbe(child, role) {
  let latest = null, pending = null;
  child.on('message', message => {
    if (!message || message.role !== role || !['started', 'snapshot', 'final'].includes(message.cost)) return;
    if (message.cost !== 'started') {
      const parsed = parseCostSnapshot(message.snapshot);
      if (!parsed || parsed.role !== role) return;
      latest = parsed;
    }
    if (pending?.kind === message.cost) pending.resolve(latest);
  });
  function request(kind) {
    if (pending || !child.connected) return Promise.reject(new Error('COST_CHANNEL_UNAVAILABLE'));
    return new Promise((resolve, reject) => {
      let timer;
      const cleanup = () => { clearTimeout(timer); child.off('close', onClose); if (pending === current) pending = null; };
      const refuse = code => { if (pending === current) { cleanup(); reject(new Error(code)); } };
      const onClose = () => refuse('COST_CHANNEL_CLOSED');
      const current = { kind: kind === 'start' ? 'started' : 'snapshot', resolve: value => { cleanup(); resolve(value); } };
      pending = current; timer = setTimeout(() => refuse('COST_CHANNEL_TIMEOUT'), 1500);
      child.once('close', onClose);
      try { child.send({ cost: kind }, error => { if (error) refuse('COST_CHANNEL_UNAVAILABLE'); }); }
      catch { refuse('COST_CHANNEL_UNAVAILABLE'); }
    });
  }
  return Object.freeze({ start: () => request('start'), stop: () => request('stop'), latest: () => latest });
}
module.exports = { LABELS, LEGACY_LABELS, MAX_BYTES, createCostRecorder, parseCostSnapshot, installCostProbe, connectCostProbe };
