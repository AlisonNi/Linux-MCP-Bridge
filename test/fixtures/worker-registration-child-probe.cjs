'use strict';
// Test preload only, selected explicitly by the fixture's argv. No production hook.
const fs = require('node:fs/promises');
const path = require('node:path');
let file = path.join(process.argv[3], 'launch-status.json');
const open = fs.open;
let point = null, index = 0, handles = 0, resume, armed = false;
const send = value => process.send?.(value);
process.on('message', message => {
  if (message?.probe === 'arm' && !armed && ['NAMED', 'CURRENT'].includes(message.point)) {
    armed = true;
    if (message.kind === 'ledger') file = path.join(process.argv[3], 'ledger.json');
    point = message.point; index = point === 'NAMED' ? 2 : 3; send({ probe: 'armed' });
  } else if (message?.probe === 'release') resume?.();
});
fs.open = async function(name, ...args) {
  const handle = await open.call(this, name, ...args);
  if (!armed || name !== file) return handle;
  handles++;
  if (handles === 2) { send({ probe: 'reopened' }); fs.open = open; }
  if (handles !== 1) return handle;
  const stat = handle.stat.bind(handle); let calls = 0;
  handle.stat = async () => {
    const value = await stat(); calls++;
    if (calls === index) {
      let timer;
      try {
        await new Promise((resolve, reject) => {
          resume = resolve; timer = setTimeout(() => reject(new Error('CHILD_PROBE_TIMEOUT')), 1500);
          send({ probe: 'paused', point, links: value.nlink });
        });
      } finally { clearTimeout(timer); resume = null; }
    } else if (calls === index + 1) send({ probe: 'rechecked', point, links: value.nlink });
    return value;
  };
  return handle;
};
