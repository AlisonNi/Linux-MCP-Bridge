'use strict';
// Use the SDK's public request handler API so validation failures and domain
// failures share one result format. Each call still validates its strict input
// and output schemas; the invocation retains audit and live permission checks.
const { CallToolRequestSchema, ListToolsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');
const { toJsonSchemaCompat } = require('@modelcontextprotocol/sdk/server/zod-json-schema-compat.js');
const crypto = require('node:crypto');
const agent = require('./agent.cjs');
const { errorSchema } = require('./tool-schemas.cjs');

function advertisedOutput(schema) {
  if (!schema) return undefined;
  const success = toJsonSchemaCompat(schema, { strictUnions: true, pipeStrategy: 'output' });
  const failure = toJsonSchemaCompat(errorSchema, { strictUnions: true, pipeStrategy: 'output' });
  const { required = [], ...base } = success;
  // Some SDK clients validate structuredContent even on isError. Preserve the success
  // properties and strict success requirements, and explicitly declare the error alternative.
  return { ...base, type: 'object', properties: { ...success.properties, ...failure.properties },
    anyOf: [{ required, not: { required: ['error'] } }, { required: ['error'] }] };
}

function validationResult(error, input) {
  const issues = [];
  const receivedTypes = new Set(['string', 'number', 'boolean', 'object', 'array', 'undefined', 'null', 'nan', 'bigint', 'symbol', 'function', 'unknown', 'never', 'void']);
  const safePath = path => path.map(part => typeof part === 'string' ? part.slice(0, 160) : part);
  const totalIssues = error.issues.reduce((n, issue) => n + (issue.code === 'unrecognized_keys' ? issue.keys.length : 1), 0);
  for (const issue of error.issues) {
    if (issues.length >= 12) break;
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys.slice(0, 12 - issues.length)) issues.push({
        code: 'unknown_field', path: safePath([...issue.path, key]), expected: 'a field declared in tools/list', receivedType: 'unknown field'
      });
    } else issues.push({ code: issue.code, path: safePath(issue.path),
      expected: issue.expected || (issue.minimum !== undefined ? 'minimum ' + issue.minimum : issue.maximum !== undefined ? 'maximum ' + issue.maximum : 'the declared schema constraint'),
      receivedType: receivedTypes.has(issue.received) ? issue.received : 'invalid value' });
  }
  const first = issues[0], field = first?.path.join('.') || 'arguments';
  const label = first?.code === 'unknown_field' ? 'unknown field '
    : first?.code === 'invalid_type' && first.receivedType === 'undefined' ? 'missing required field '
      : first?.code === 'invalid_type' ? 'invalid type for field '
        : ['too_small', 'too_big'].includes(first?.code) ? 'value out of range for field ' : 'invalid value for field ';
  return agent.errorResult('INVALID_ARGUMENT: ' + label + field + '; check tools/list', {
    actionMayHaveCompleted: false, details: { issues, issuesTruncated: totalIssues > issues.length, allowedFields: Object.keys(input.shape) }
  });
}

const MAX_TOOL_INPUT_ELEMENTS = 1000;

// Matches @modelcontextprotocol/sdk 1.32.2 toolInputElementCount semantics:
// counts array elements and own object members iteratively without allocating
// intermediate key arrays, stopping immediately once count exceeds max.
function toolInputElementCount(value, max) {
  let count = 0;
  const stack = [value];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const child of node) {
        if (++count > max) return count;
        if (child !== null && typeof child === 'object') stack.push(child);
      }
    } else {
      for (const key in node) {
        if (!Object.prototype.hasOwnProperty.call(node, key)) continue;
        if (++count > max) return count;
        const child = node[key];
        if (child !== null && typeof child === 'object') stack.push(child);
      }
    }
  }
  return count;
}

function installToolCalls(server, tools, { audit, workspaceId, runtimeInstanceId, maxToolInputElements = MAX_TOOL_INPUT_ELEMENTS } = {}) {
  // Public MCP request API; never patch SDK internals or client-specific handlers.
  server.server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [...tools.entries()]
    .filter(([_name, tool]) => tool.registered.enabled).map(([name, tool]) => ({ name, description: tool.description,
      inputSchema: toJsonSchemaCompat(tool.input, { strictUnions: true, pipeStrategy: 'input' }),
      ...(tool.output ? { outputSchema: advertisedOutput(tool.output) } : {}), annotations: tool.annotations,
      execution: { taskSupport: 'forbidden' } })) }));
  server.server.setRequestHandler(CallToolRequestSchema, async request => {
    // Server-generated correlation only; never trust or log caller-supplied IDs/arguments.
    const requestId = crypto.randomUUID();
    const attach = result => {
      const error = result.isError && result.structuredContent?.error ? { ...result.structuredContent.error, requestId } : null;
      return { ...result, ...(error ? { structuredContent: { ...result.structuredContent, error },
        // Keep legacy content[0] text; a second model-visible block preserves semantics if a host hides structuredContent.
        content: [...result.content, { type: 'text', text: JSON.stringify({ error }) }] } : {}),
        _meta: { ...result._meta, localbridge: { requestId, runtimeInstanceId } } };
    };
    const tool = tools.get(request.params.name);
    const reject = async result => {
      try { if (audit) await audit.record({ event: 'tool.rejected', workspaceId, tool: tool ? request.params.name : null,
        requestId, outcome: result.structuredContent.error.code }); }
      catch { return attach(agent.errorResult('AUDIT_UNAVAILABLE: request not executed', { actionMayHaveCompleted: false })); }
      return attach(result);
    };
    if (!tool || !tool.registered.enabled) return reject(agent.errorResult('TOOL_NOT_FOUND: discover available tools with tools/list', { actionMayHaveCompleted: false }));
    if (request.params.task) return reject(agent.errorResult('INVALID_ARGUMENT: task augmentation is unsupported; run_command already returns a jobId', { actionMayHaveCompleted: false }));
    const rawArgs = request.params.arguments ?? {};
    if (toolInputElementCount(rawArgs, maxToolInputElements) > maxToolInputElements) {
      return reject(agent.errorResult(`INVALID_ARGUMENT: arguments exceed maximum of ${maxToolInputElements} elements`, { actionMayHaveCompleted: false }));
    }
    const parsed = await tool.input.safeParseAsync(rawArgs);
    if (!parsed.success) return reject(validationResult(parsed.error, tool.input));
    const result = await tool.invoke(parsed.data, { requestId });
    if (!result.isError && tool.output) {
      const checked = await tool.output.safeParseAsync(result.structuredContent);
      if (!checked.success) {
        try { if (audit) await audit.record({ event: 'tool.output.invalid', workspaceId, tool: request.params.name, requestId, outcome: 'inspect_state' }); }
        catch { return attach(agent.errorResult('AUDIT_UNAVAILABLE: inspect the action result before retrying', { readOnly: tool.annotations.readOnlyHint, actionMayHaveCompleted: true })); }
        return attach(agent.errorResult('OUTPUT_VALIDATION_FAILED: inspect the action result before retrying', { readOnly: tool.annotations.readOnlyHint, actionMayHaveCompleted: true }));
      }
    }
    return attach(result);
  });
}
module.exports = { installToolCalls, advertisedOutput, MAX_TOOL_INPUT_ELEMENTS, toolInputElementCount };
