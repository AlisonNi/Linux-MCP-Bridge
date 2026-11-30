'use strict';
const { createHash } = require('node:crypto');
const { z } = require('zod');

const frameDigest = z.string().regex(/^[0-9a-f]{64}$/);
const v4l2FixtureScenario = z.object({
  width: z.number().int().min(1).max(1920),
  height: z.number().int().min(1).max(1080),
  pixelFormat: z.literal('RGB3'),
  frameCount: z.number().int().min(1).max(8),
  expectedFrameSha256: frameDigest
}).strict();

async function verifyFixtureFrames(handle, scenario, signal) {
  signal.throwIfAborted();
  const actual = await handle.negotiate({
    width: scenario.width, height: scenario.height, pixelFormat: scenario.pixelFormat
  }, signal);
  signal.throwIfAborted();
  if (!actual || actual.width !== scenario.width || actual.height !== scenario.height ||
      actual.pixelFormat !== scenario.pixelFormat || actual.stride !== scenario.width * 3)
    throw new Error('FORMAT_MISMATCH');
  const bytesPerFrame = actual.stride * scenario.height;
  let previous = null;
  const frames = [];
  for (let i = 0; i < scenario.frameCount; i++) {
    const frame = await handle.readFrame(signal);
    signal.throwIfAborted();
    if (!frame || !Buffer.isBuffer(frame.bytes) || frame.bytes.length !== bytesPerFrame ||
        !Number.isSafeInteger(frame.sequence) || frame.sequence < 0 ||
        (previous !== null && frame.sequence !== previous + 1)) throw new Error('FRAME_INVALID');
    const sha256 = createHash('sha256').update(frame.bytes).digest('hex');
    if (sha256 !== scenario.expectedFrameSha256) throw new Error('FRAME_MISMATCH');
    previous = frame.sequence;
    frames.push({ sequence: frame.sequence, bytes: frame.bytes.length, sha256 });
  }
  return { width: actual.width, height: actual.height, pixelFormat: actual.pixelFormat, stride: actual.stride, frames };
}

module.exports = { v4l2FixtureScenario, verifyFixtureFrames };
