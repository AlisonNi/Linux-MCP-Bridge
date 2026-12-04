# LocalBridge 0.6.0 发布说明

普通 Jobs 继续作为默认后端。Native Worker 是生产级显式 opt-in，范围限于非 root Linux 用户级 systemd、单工作区受管回环 Streamable HTTP。

- 启用时按 [运维命令](COMMANDS.md#32-执行后端与-native-worker-运维) 准备通知组件，使用 `lb native-start` 和显式 ACK，核实 `native-status` 为 `ready` 后接入客户端。
- 状态管理使用 `native-status`。维护前暂停新作业，由原 owner 使用 `native-handoff` 替换 MCP 前台，确认同端口、原 Worker、原 jobId 和原截止时间。客户端重连后用原 jobId 对账。
- 正常 E2 停机使用 `native-stop`，紧急停机使用 `native-panic`。核实原代次关闭和终止回执后，可用 `native-jobs`、`native-job` 或受授权回环 `native-archive-mcp` 读取原归档。
- 停机、交接或回执未核实时继续冻结，由原 owner 按原 operationId 对账并保留证据。核实原代次关闭后，方可人工选择普通 Jobs。原作业不接管、不自动重放。

Native 公网 HTTPS（含维护交接）、跨主机 Tailscale Serve、OpenAI Secure MCP Tunnel 和 Gemini OAuth 均不在本版 Native 支持范围内。

既有真机、官方 MCP SDK 和 ChatGPT 网页 EV-01/02/03 证据沿用原范围。历史完整串行验证为 2179 项，2172 通过、6 失败、1 跳过，退出码 1。已记录风险包括三项历史 CURRENT/LINKS 拒绝、v3 CURRENT/IDENTITY 拒绝和历史 after-publish 异常，启动仍可能失败并进入冻结。ESRCH 测试清理竞争已修复，x86_64 交叉编译用例在 ARM64 上按条件跳过。本版纳入固定分类的发布失败诊断，历史结果保持原样。
