'use strict';
// Short local lab orchestration. No native start driver, CLI, production switch or autostart.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { isDeepStrictEqual: same } = require('node:util');
const { isInstanceRegistry, ROLES } = require('./worker-instances.cjs');
const { createActivationAnchor } = require('./worker-activation.cjs');
const { stagedUnitProperties } = require('./worker-systemd-policy.cjs');
const { processIdentity } = require('./worker-prototype.cjs');
const fail = code => { throw Object.assign(new Error(code), { code }); };
const clone = value => JSON.parse(JSON.stringify(value));
function freeze(value) { Object.freeze(value); for (const v of Object.values(value)) if (v && typeof v === 'object') freeze(v); return value; }
const ORDER = ['worker', 'guard', 'controller'], CLEANUP = ['controller', 'worker', 'guard'];

function createInstanceLauncher({ registry, driver, timeoutMs = 1500, budgetMs = 15000, mode = 'short-lab' } = {}) {
  if (!isInstanceRegistry(registry) || !driver || ['start', 'inspect', 'ready', 'admit', 'stop'].some(k => typeof driver[k] !== 'function') ||
      !Number.isInteger(timeoutMs) || timeoutMs < 20 || timeoutMs > 1500 || !Number.isInteger(budgetMs) ||
      budgetMs < timeoutMs || budgetMs > 60000 || !['short-lab', 'staged-guard'].includes(mode) ||
      mode === 'staged-guard' && typeof driver.prepare !== 'function') fail('WORKER_LAUNCH_OPTIONS_INVALID');
  const staged = mode === 'staged-guard';
  let used = false;
  return Object.freeze({ deploymentReady: false, evidence: 'injected-start-driver-only',
    async start() {
      if (used) fail('WORKER_LAUNCH_ALREADY_USED'); used = true;
      const ledger = await registry.inspect(), context = ledger.context, startedWall = Date.now(), startedMono = performance.now();
      const remaining = Date.parse(context.deadline) - startedWall;
      if (ledger.entries.length || ledger.execution || await registry.read('launch-owner.json') || await registry.read('launch-status.json'))
        fail('WORKER_LAUNCH_EXISTING_STATE');
      // A6's guard has a 60s lifetime, not an unlimited standby lifetime. Refuse longer
      // windows until the separate event-trigger/owner runtime has been designed and accepted.
      if (remaining < 3000 || remaining > (staged ? 1800000 : 60000)) fail('WORKER_LAUNCH_LAB_WINDOW_REQUIRED');
      const p = await processIdentity(), owner = { version: staged ? 2 : 1, ...(staged ? { mode, clockAnchor: createActivationAnchor(context) } : {}), launchId: crypto.randomUUID(), context,
        owner: { pid: p.pid, bootId: p.bootId, startTime: p.startTime } };
      const file = path.join(registry.directory, 'launch-owner.json'); let handle;
      try {
        handle = await fs.open(file, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
        await handle.writeFile(JSON.stringify(owner)); await handle.sync();
      } catch { fail('WORKER_LAUNCH_OWNERSHIP_UNCERTAIN'); }
      finally { await handle?.close(); }
      const cutoffMono = startedMono + remaining;
      const until = performance.now() + budgetMs, attempted = [], bound = {}, plans = {};
      let uncertain = false, phase = 'preparing', rollbackLease = null, status = null, bootstrap;
      const time = () => { if (performance.now() >= until) { uncertain = true; fail('WORKER_LAUNCH_BUDGET_EXHAUSTED'); } };
      async function check({ cleanup = false } = {}) {
        time(); await registry.check();
        if (Date.now() < startedWall) fail('WORKER_LAUNCH_CLOCK_CHANGED');
        if (!same(await registry.read('launch-owner.json'), owner)) fail('WORKER_LAUNCH_OWNER_CHANGED');
        const current = await registry.inspect(), root = await fs.lstat(context.workspace.root);
        if (!same(current.context, context) || !root.isDirectory() || root.isSymbolicLink() ||
            await fs.realpath(context.workspace.root) !== context.workspace.root ||
            String(root.dev) !== context.workspace.dev || String(root.ino) !== context.workspace.ino)
          fail('WORKER_LAUNCH_SCOPE_CHANGED');
        if (status && !same(await registry.read('launch-status.json'), status)) fail('WORKER_LAUNCH_STATUS_CHANGED');
        if (current.execution?.state === 'active' && current.execution.leaseId !== rollbackLease?.leaseId)
          fail('WORKER_LAUNCH_EXECUTION_CONFLICT');
        await bootstrap?.verify();
        if (!cleanup && (Date.now() >= Date.parse(context.deadline) || performance.now() >= cutoffMono)) fail('WORKER_LAUNCH_EXPIRED');
        time();
      }
      async function save(next) {
        await check({ cleanup: true });
        const value = { version: owner.version, ...(staged ? { mode } : {}), launchId: owner.launchId, phase: next, deadline: context.deadline,
          attempted: [...attempted], generations: Object.fromEntries(Object.entries(plans).map(([r, v]) => [r, v.generationId])) };
        let h;
        try {
          h = await fs.open(path.join(registry.directory, 'launch-status.next'),
            constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
          await h.writeFile(JSON.stringify(value)); await h.sync(); await h.close(); h = null;
          await check({ cleanup: true });
          await fs.rename(path.join(registry.directory, 'launch-status.next'), path.join(registry.directory, 'launch-status.json'));
          const dir = await fs.open(registry.directory, constants.O_RDONLY | constants.O_DIRECTORY);
          try { await dir.sync(); } finally { await dir.close(); }
          status = value; phase = next;
        } finally { await h?.close(); }
      }
      async function invoke(fn, { cleanup = false } = {}) {
        await check({ cleanup }); let timer; const abort = new AbortController();
        try {
          const result = await Promise.race([Promise.resolve().then(() => fn(abort.signal)), new Promise((_, reject) => {
            timer = setTimeout(() => { uncertain = true; abort.abort(); reject(new Error('WORKER_LAUNCH_ACTION_UNCERTAIN')); },
              Math.max(1, Math.min(timeoutMs, until - performance.now())));
          })]);
          await check({ cleanup }); return result;
        } catch { uncertain = true; fail('WORKER_LAUNCH_ACTION_UNCERTAIN'); }
        finally { clearTimeout(timer); }
      }
      async function observe(expected, cleanup = false) {
        const current = await invoke(signal => driver.inspect(expected, { signal }), { cleanup });
        if (current?.unit === null && current.lastInvocationId === expected.invocationId && current.groupEmpty === true) return false;
        if (!same(current?.unit, expected) || current.groupEmpty !== false) { uncertain = true; fail('WORKER_LAUNCH_GENERATION_UNVERIFIED'); }
        return true;
      }
      async function ready(role) {
        const expected = bound[role].observed;
        if (!await observe(expected)) fail('WORKER_LAUNCH_NOT_READY');
        const value = await invoke(signal => driver.ready(plans[role], expected, { signal }));
        if (value?.ready === false) fail('WORKER_LAUNCH_NOT_READY');
        if (!same(value, { ready: true, role, generationId: plans[role].generationId, invocationId: expected.invocationId,
          workerRuntimeInstanceId: context.workerRuntimeInstanceId, deadline: context.deadline,
          authorizationHash: context.authorizationHash, admissionClosed: true })) {
          uncertain = true; fail('WORKER_LAUNCH_READINESS_UNVERIFIED');
        }
      }
      async function rollback() {
        await save('rolling-back');
        rollbackLease = await registry.lock('execution');
        const record = clone(await registry.inspect());
        if (record.execution?.state === 'active') fail('WORKER_LAUNCH_EXECUTION_CONFLICT');
        record.execution = { leaseId: rollbackLease.leaseId, state: 'active' }; await registry.save(record);
        for (const role of CLEANUP.filter(r => bound[r])) {
          const e = bound[role], expected = e.observed;
          if (await observe(expected, true)) {
            const ack = await invoke(signal => driver.stop(expected, { reason: 'stop', signal,
              leaseId: rollbackLease.leaseId, generations: status.generations }), { cleanup: true });
            if (ack?.matched !== true || await observe(expected, true)) fail('WORKER_LAUNCH_ROLLBACK_UNVERIFIED');
          }
          await check({ cleanup: true });
          const current = clone(await registry.inspect());
          const entry = current.entries.find(x => x.generationId === e.generationId);
          if (!entry || entry.state !== 'bound' || !same(entry.observed, expected)) fail('WORKER_LAUNCH_GENERATION_UNVERIFIED');
          entry.state = 'retired'; await registry.save(current);
        }
        const completed = clone(await registry.inspect()); completed.execution.state = 'complete';
        await registry.save(completed); await registry.unlock(rollbackLease); rollbackLease = null;
        await save('rolled-back');
      }
      try {
        await save('preparing');
        for (const role of ROLES) {
          await check(); const entry = await registry.allocate(role);
          plans[role] = { role, generationId: entry.generationId, unit: entry.unit, launchId: owner.launchId,
            context, admissionClosed: true, properties: { KillMode: 'control-group', SendSIGKILL: true, Restart: 'no',
              UMask: 0o077, NoNewPrivileges: true, TimeoutStopUSec: role === 'guard' ? 5000000 : 15000000,
              RuntimeMaxUSec: 0 } };
        }
        await save('starting');
        for (const role of ORDER) {
          await check(); attempted.push(role); await save('starting');
          const result = await invoke(signal => {
            const left = Math.floor(Math.min(Date.parse(context.deadline) - Date.now(), cutoffMono - performance.now()));
            if (left <= 0) fail('WORKER_LAUNCH_EXPIRED');
            plans[role].properties.RuntimeMaxUSec = left * 1000;
            if (staged) Object.assign(plans[role].properties, stagedUnitProperties({ role, remainingMs: left }));
            plans[role] = freeze(plans[role]);
            // A native start driver must recalculate against this absolute deadline at
            // its own dispatch boundary too; a delayed caller cannot extend the grant.
            return driver.start(plans[role], { signal });
          });
          if (same(result, { accepted: false })) { attempted.pop(); await save('starting'); fail('WORKER_LAUNCH_START_REFUSED'); }
          if (result?.accepted !== true || !result.unit) { uncertain = true; fail('WORKER_LAUNCH_START_UNVERIFIED'); }
          // Bind validates generated name, boot, PID/InvocationID uniqueness and group separation.
          try { bound[role] = await registry.bind(plans[role].generationId, result.unit); }
          catch { uncertain = true; fail('WORKER_LAUNCH_BIND_UNVERIFIED'); }
          await ready(role);
        }
        for (const role of ORDER) await ready(role);
        if (staged) {
          await save('registering');
          bootstrap = await require('./worker-bootstrap.cjs').createBootstrapScope({ registry,
            generations: status.generations, launchId: owner.launchId });
          const receipt = await invoke(signal => driver.prepare({ permit: bootstrap.permit,
            generations: status.generations, signal }));
          await bootstrap.complete(receipt);
        }
        await save('admitting');
        const expected = bound.controller.observed;
        const ack = await invoke(signal => driver.admit(expected, { launchId: owner.launchId, deadline: context.deadline,
          generations: status.generations, signal }));
        if (!same(ack, { admitted: true, launchId: owner.launchId, controllerInvocationId: expected.invocationId,
          deadline: context.deadline })) { uncertain = true; fail('WORKER_LAUNCH_ADMISSION_UNVERIFIED'); }
        await save('admitted');
        return freeze({ ready: true, deploymentReady: false, evidence: 'injected-start-driver-only',
          launchId: owner.launchId, deadline: context.deadline, generations: status.generations });
      } catch (e) {
        bootstrap?.revoke();
        let rollbackVerified = false;
        if (!uncertain) {
          try { await rollback(); rollbackVerified = true; } catch { uncertain = true; }
        }
        if (uncertain) { try { await save('quarantined'); } catch { /* The last durable phase remains incomplete; never reap it. */ } }
        return freeze({ ready: false, deploymentReady: false, evidence: 'injected-start-driver-only',
          launchId: owner.launchId, phase, quarantined: uncertain, rollbackVerified,
          code: /^WORKER_LAUNCH_[A-Z_]+$/.test(e.code || '') ? e.code : 'WORKER_LAUNCH_UNVERIFIED' });
      }
    }
  });
}
module.exports = { createInstanceLauncher };
