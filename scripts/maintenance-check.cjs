'use strict';
// Read-only, loopback-only job inventory. No command submissions and no service mutations.
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { loadConfig } = require('../src/config.cjs');
async function inspectMaintenance({ configPath, port = 6793 } = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('INVALID_PORT');
  const workspaces = (await loadConfig(configPath)).filter(w => w.enabled);
  if (!workspaces.length) throw new Error('MAINTENANCE_UNKNOWN');
  const activeJobs = []; let runtimeInstanceId;
  for (const workspace of workspaces) {
    const client = new Client({ name: 'localbridge-local-maintenance', version: '1' });
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp/${workspace.token}`),
      { fetch: (url, init) => fetch(url, { ...init, redirect: 'error' }) });
    try {
      await client.connect(transport, { timeout: 5000 });
      await client.listTools(undefined, { timeout: 5000 });
      const call = async name => {
        const result = await client.callTool({ name, arguments: {} }, undefined, { timeout: 5000 });
        if (result.isError || !result.structuredContent) throw new Error('MAINTENANCE_UNKNOWN');
        return result.structuredContent;
      };
      const info = await call('connection_info');
      if (typeof info.runtimeInstanceId !== 'string' || (runtimeInstanceId && runtimeInstanceId !== info.runtimeInstanceId))
        throw new Error('MAINTENANCE_RUNTIME_CHANGED');
      runtimeInstanceId = info.runtimeInstanceId;
      if (!info.commandsEnabled) continue;
      const result = await call('list_commands');
      if (!Array.isArray(result.jobs)) throw new Error('MAINTENANCE_UNKNOWN');
      for (const job of result.jobs) if (!job.completed)
        activeJobs.push({ workspaceId: workspace.id, jobId: job.jobId, status: job.status });
    } finally {
      await transport.terminateSession().catch(() => {});
      await client.close().catch(() => {});
    }
  }
  return { safeAtCheck: activeJobs.length === 0, runtimeInstanceId, checkedWorkspaces: workspaces.length, activeJobs,
    note: 'Snapshot only. Stop submitting new work during the maintenance window; restart terminates commands and sessions.' };
}
if (require.main === module) inspectMaintenance({ configPath: process.env.LOCALBRIDGE_CONFIG_PATH,
  port: Number(process.env.LB_PORT || 6793) }).then(result => {
  console.log(JSON.stringify(result)); if (!result.safeAtCheck) process.exitCode = 1;
}).catch(() => { console.error('MAINTENANCE_UNKNOWN: cannot verify all enabled workspaces; service was not changed.'); process.exitCode = 2; });
module.exports = { inspectMaintenance };
