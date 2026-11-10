'use strict';
// Stop only the ChildProcess object created by this fixture. No PID/name lookup.
async function stopFixtureProcess(child, closed, timeoutMs = 1500) {
  if (!child) return;
  async function wait() {
    let timer;
    try { return await Promise.race([Promise.resolve(closed).then(() => true), new Promise(resolve => { timer = setTimeout(() => resolve(false), timeoutMs); })]); }
    finally { clearTimeout(timer); }
  }
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  if (await wait()) return;
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  if (!await wait()) throw new Error('FIXTURE_PROCESS_NOT_CLOSED');
}
module.exports = { stopFixtureProcess };
