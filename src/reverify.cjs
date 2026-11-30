'use strict';
// Links an original failing build/test/run evidence chain to its repaired
// re-verification chain using job IDs, source digests, fixed input digests,
// artifact digests, and output evidence digests.
const { createHash } = require('node:crypto');
const { z } = require('zod');

const id = z.string().min(1).max(80);
const digestStr = z.string().regex(/^(?:sha256:)?[0-9a-f]{64}$/);

const baselineSchema = z.object({
  buildJobId: id,
  runJobId: id,
  sourceDigest: digestStr,
  artifactSha256: digestStr,
  inputSha256: digestStr,
  evidenceSha256: digestStr,
  diagnosticSourceId: id.optional(),
  state: z.enum(['failed', 'interrupted']),
  reason: z.string().min(1).max(128)
}).strict();

const repairSchema = z.object({
  fileVersionBefore: digestStr,
  fileVersionAfter: digestStr,
  buildJobId: id,
  runJobId: id,
  sourceDigest: digestStr,
  artifactSha256: digestStr,
  inputSha256: digestStr,
  evidenceSha256: digestStr,
  state: z.literal('passed')
}).strict();

function refuse(code) {
  throw Object.assign(new Error(code), { code });
}

function createReverificationRecord({ baseline, repair }) {
  const b = baselineSchema.safeParse(baseline);
  const r = repairSchema.safeParse(repair);
  if (!b.success || !r.success) refuse('REVERIFY_INVALID');
  const base = b.data;
  const fix = r.data;
  if (fix.fileVersionBefore === fix.fileVersionAfter) refuse('REVERIFY_NO_EDIT');
  if (fix.sourceDigest === base.sourceDigest) refuse('REVERIFY_SOURCE_UNCHANGED');
  if (fix.inputSha256 !== base.inputSha256) refuse('REVERIFY_INPUT_DRIFT');
  if (fix.buildJobId === base.buildJobId || fix.runJobId === base.runJobId) refuse('REVERIFY_JOB_REUSED');
  if (fix.evidenceSha256 === base.evidenceSha256) refuse('REVERIFY_EVIDENCE_UNCHANGED');
  const payload = {
    version: 1,
    baseline: base,
    repair: fix,
    verifiedLinks: {
      sameFixedInput: true,
      sourceChanged: true,
      artifactChanged: fix.artifactSha256 !== base.artifactSha256,
      distinctJobs: true,
      evidenceChanged: true
    }
  };
  const reverificationDigest = 'sha256:' + createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return Object.freeze({ ...payload, reverificationDigest });
}

module.exports = { createReverificationRecord };
