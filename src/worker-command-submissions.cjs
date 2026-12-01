'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const LIMIT = 1024;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const UNKNOWN = 'WORKER_SUBMISSION_UNVERIFIED';
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function syncDirectory(directory) {
  const fd = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function openCommandSubmissions(parent, { runtimeInstanceId, generationId, authorizationHash }) {
  if (!UUID.test(runtimeInstanceId) || !UUID.test(generationId) || !/^[0-9a-f]{64}$/.test(authorizationHash))
    throw new Error('WORKER_SUBMISSION_SCOPE_INVALID');
  const directory = path.join(parent, 'command-submissions');
  // The Native startup claim is exclusive. Preserve a prior journal if this
  // registry is ever offered again, including a partially initialized one.
  fs.mkdirSync(directory, { mode: 0o700 });
  const original = fs.lstatSync(directory);
  syncDirectory(parent);
  const known = new Map();

  function fileFor(runtime, id) {
    if (runtime !== runtimeInstanceId) throw new Error('WORKER_IDENTITY_MISMATCH');
    if (typeof id !== 'string' || !UUID.test(id)) throw new Error('INVALID_ARGUMENT');
    const current = fs.lstatSync(directory, { throwIfNoEntry: false });
    if (!current?.isDirectory() || current.dev !== original.dev || current.ino !== original.ino ||
        current.uid !== process.getuid() || (current.mode & 0o077)) throw new Error(UNKNOWN);
    return path.join(directory, id + '.json');
  }

  function read(runtime, id) {
    const file = fileFor(runtime, id);
    let fd;
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW);
      const expected = known.get(id);
      const stat = fs.fstatSync(fd);
      if (!expected || !stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o600 || stat.nlink !== 1 ||
          stat.size !== expected.length) throw new Error(UNKNOWN);
      const bytes = Buffer.alloc(expected.length + 1);
      const count = fs.readSync(fd, bytes);
      if (count !== expected.length || !expected.equals(bytes.subarray(0, count))) throw new Error(UNKNOWN);
      return JSON.parse(expected);
    } catch (error) {
      if (fd === undefined && error.code === 'ENOENT' && !known.has(id)) return null;
      throw new Error(UNKNOWN);
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  }

  function reserve(runtime, id, { command, cwd, timeoutSeconds }) {
    const file = fileFor(runtime, id);
    const requestHash = hash([command, cwd, timeoutSeconds]);
    const previous = read(runtime, id);
    if (previous) {
      if (previous.requestHash !== requestHash) throw new Error('INVALID_ARGUMENT: submission identifies a different command');
      return { jobId: previous.jobId, fresh: false };
    }
    if (known.size >= LIMIT) throw new Error('JOB_ARCHIVE_FULL: command submission limit reached');
    const jobId = randomUUID();
    const bytes = Buffer.from(JSON.stringify({ version: 1, submissionId: id, jobId, runtimeInstanceId,
      generationId, authorizationHash, requestHash }));
    const temporary = path.join(directory, id + '.pending');
    known.set(id, null);
    try {
      const fd = fs.openSync(temporary, 'wx', 0o600);
      try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.linkSync(temporary, file);
      fs.unlinkSync(temporary);
      syncDirectory(directory);
      known.set(id, bytes);
    } catch { throw new Error(UNKNOWN); }
    return { jobId, fresh: true };
  }

  return { read, reserve };
}

module.exports = { openCommandSubmissions };
