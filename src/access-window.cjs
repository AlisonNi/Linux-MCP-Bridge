'use strict';
// Read-only hints for planning work. Existing guards/controllers own shutdown.
const WARNING_SECONDS = 300;
const ACCESS_WINDOW_TOOLS = Object.freeze(['connection_info', 'workspace_info', 'run_command',
  'get_command_output', 'list_commands', 'cancel_command']);

function accessWindow(deadlines = [], now = Date.now()) {
  if (!Array.isArray(deadlines) || [...deadlines, now].some(value =>
    !Number.isSafeInteger(value) || value < 0 || value > 8640000000000000))
    throw new Error('ACCESS_WINDOW_INVALID');
  const deadline = deadlines.length ? Math.min(...deadlines) : null;
  const remainingSeconds = deadline === null ? null : Math.floor(Math.max(0, deadline - now) / 1000);
  const state = deadline === null ? 'unknown' : deadline <= now ? 'expired'
    : deadline - now <= WARNING_SECONDS * 1000 ? 'ending-soon' : 'active';
  return { observedAt: new Date(now).toISOString(), deadlineKnown: deadline !== null,
    expiresAt: deadline === null ? null : new Date(deadline).toISOString(), remainingSeconds, state,
    endingSoon: state === 'ending-soon' || state === 'expired', warningThresholdSeconds: WARNING_SECONDS,
    advisoryOnly: true, mayCloseEarlier: true,
    guidance: deadline === null
      ? 'No deadline was supplied to this backend. This does not mean unlimited access or prove public connectivity. Save progress regularly and respect owner stop, revocation and service limits.'
      : (state === 'active'
        ? 'Check this budget before starting long work. The known close time is not a minimum uptime guarantee; stop, revocation or failures may close access sooner. '
        : 'Save changes and PROJECT_PLAN.md now; record jobIds, confirmed results and next steps. Avoid starting work unlikely to finish before expiresAt. ') +
        'This hint never renews access or changes command timeouts. After reconnecting compare runtimeInstanceId and inspect existing jobs/file versions before any uncertain replay.' };
}
module.exports = { accessWindow, ACCESS_WINDOW_TOOLS, WARNING_SECONDS };
