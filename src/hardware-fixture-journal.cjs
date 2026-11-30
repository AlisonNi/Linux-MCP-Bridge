'use strict';
// The launcher holds flock on the directory for this process's lifetime.
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { z } = require('zod');

const atom = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const entry = z.object({
  key: z.string().regex(/^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-]{1,64}$/),
  lockGroup: atom, jobId: z.string().uuid(), state: z.enum(['claimed', 'released'])
}).strict();
const ledger = z.object({
  version: z.literal(1), scope: z.string().regex(/^[a-f0-9]{64}$/),
  entries: z.array(entry).max(128)
}).strict();
const fail = code => { throw Object.assign(new Error(code), { code }); };

function openFixtureJournal(directoryFd, scope) {
  const directory = '/proc/self/fd/' + directoryFd;
  const file = directory + '/leases.json';
  const marker = directory + '/initialized';
  let entries = [], healthy = true;
  try {
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.uid !== process.getuid() || (st.mode & 0o077) || st.nlink !== 1 || st.size > 65536)
        fail('BROKER_LEDGER_INVALID');
      const bytes = Buffer.alloc(65537);
      const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
      if (count !== st.size) fail('BROKER_LEDGER_INVALID');
      const value = ledger.parse(JSON.parse(bytes.subarray(0, count).toString('utf8')));
      if (value.scope !== scope || new Set(value.entries.map(x => x.key)).size !== value.entries.length ||
          new Set(value.entries.map(x => x.jobId)).size !== value.entries.length) fail('BROKER_LEDGER_INVALID');
      entries = value.entries;
    } finally { fs.closeSync(fd); }
  } catch (error) {
    if (error.code !== 'ENOENT' || fs.readdirSync(directory).includes('initialized')) fail('BROKER_LEDGER_INVALID');
  }
  const publish = next => {
    const temp = directory + '/.leases-' + randomUUID();
    try {
      const fd = fs.openSync(temp, 'wx', 0o600);
      try {
        fs.writeFileSync(fd, JSON.stringify({ version: 1, scope, entries: next }) + '\n');
        fs.fsyncSync(fd);
      } finally { fs.closeSync(fd); }
      fs.renameSync(temp, file);
      fs.fsyncSync(directoryFd);
      entries = next;
    } catch {
      healthy = false;
      fail('BROKER_LEDGER_UNAVAILABLE');
    }
  };
  if (!fs.existsSync(file)) publish(entries);
  if (!fs.readdirSync(directory).includes('initialized')) {
    const fd = fs.openSync(marker, 'wx', 0o600);
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.fsyncSync(directoryFd);
  }
  return {
    claim(record) {
      if (!healthy) fail('BROKER_LEDGER_UNAVAILABLE');
      if (entries.some(row => row.key === record.key)) fail('HARDWARE_REQUEST_RECOVERED');
      if (entries.some(row => row.lockGroup === record.lockGroup && row.state === 'claimed')) fail('DEVICE_QUARANTINED');
      if (entries.length >= 128) fail('HARDWARE_CAPACITY');
      publish([...entries, { ...record, state: 'claimed' }]);
    },
    release(jobId) {
      if (!healthy || !entries.some(row => row.jobId === jobId && row.state === 'claimed')) fail('BROKER_LEDGER_UNAVAILABLE');
      publish(entries.map(row => row.jobId === jobId ? { ...row, state: 'released' } : row));
    }
  };
}

module.exports = { openFixtureJournal };
