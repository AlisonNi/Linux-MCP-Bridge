'use strict';
// Independent read-only observer. No permit, driver, endpoint or role lifecycle.
const { inspectTerminalExecution } = require('../../src/worker-terminal-review.cjs');
process.once('message', async q => {
  const result = await inspectTerminalExecution(q);
  process.send(result, () => process.disconnect());
});
