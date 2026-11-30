'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  RK3588_HARDWARE_FLAG,
  RK3588_HARDWARE_ACK_ENV,
  RK3588_HARDWARE_ACK,
  RK3588_HARDWARE_KINDS_ENV,
  resolveRk3588HardwareAdapter
} = require('../src/rk3588-hardware-optin.cjs');

test('RK3588 hardware adapter opt-in is off by default and refuses partial/invalid env', () => {
  assert.equal(resolveRk3588HardwareAdapter({ env: {} }), null);
  assert.equal(resolveRk3588HardwareAdapter({ env: { [RK3588_HARDWARE_FLAG]: '0' } }), null);
  assert.throws(
    () => resolveRk3588HardwareAdapter({ env: { [RK3588_HARDWARE_ACK_ENV]: RK3588_HARDWARE_ACK } }),
    /RK3588_HARDWARE_OPT_IN_INVALID/
  );
  assert.throws(
    () => resolveRk3588HardwareAdapter({ env: { [RK3588_HARDWARE_FLAG]: '1' } }),
    /RK3588_HARDWARE_ACK_REQUIRED/
  );
  assert.throws(
    () => resolveRk3588HardwareAdapter({ env: { [RK3588_HARDWARE_FLAG]: '1', [RK3588_HARDWARE_ACK_ENV]: 'wrong' } }),
    /RK3588_HARDWARE_ACK_REQUIRED/
  );
  assert.throws(
    () => resolveRk3588HardwareAdapter({
      env: {
        [RK3588_HARDWARE_FLAG]: '1',
        [RK3588_HARDWARE_ACK_ENV]: RK3588_HARDWARE_ACK,
        [RK3588_HARDWARE_KINDS_ENV]: 'v4l2,gpu'
      }
    }),
    /RK3588_HARDWARE_OPT_IN_INVALID/
  );
});

test('RK3588 hardware adapter opt-in refuses public ingress and Worker backend', () => {
  const validEnv = {
    [RK3588_HARDWARE_FLAG]: '1',
    [RK3588_HARDWARE_ACK_ENV]: RK3588_HARDWARE_ACK
  };
  assert.throws(
    () => resolveRk3588HardwareAdapter({ env: validEnv, publicIngress: true }),
    /RK3588_HARDWARE_PUBLIC_REFUSED/
  );
  assert.throws(
    () => resolveRk3588HardwareAdapter({ env: validEnv, publicWorkspace: { id: 'pub', publicReadOnly: true } }),
    /RK3588_HARDWARE_PUBLIC_REFUSED/
  );
  assert.throws(
    () => resolveRk3588HardwareAdapter({ env: validEnv, commandBackend: { kind: 'worker' } }),
    /RK3588_HARDWARE_WORKER_REFUSED/
  );
});

test('RK3588 hardware adapter opt-in builds scoped adapter factory when explicitly acknowledged', () => {
  const factory = resolveRk3588HardwareAdapter({
    env: {
      [RK3588_HARDWARE_FLAG]: '1',
      [RK3588_HARDWARE_ACK_ENV]: RK3588_HARDWARE_ACK,
      [RK3588_HARDWARE_KINDS_ENV]: 'v4l2,rknn'
    }
  });
  assert.equal(factory.optIn, true);
  assert.deepEqual(factory.allowedKinds, ['v4l2', 'rknn']);
  assert.equal(typeof factory.createAdapter, 'function');
  assert.ok(factory.rknn);
  assert.equal(factory.rga, null);
});
