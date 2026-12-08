# LocalBridge 0.6.0 发布说明

普通 Jobs 继续作为默认后端。Native Worker 是非 root Linux 用户级 systemd 上的显式 opt-in，提供单工作区受管回环 Streamable HTTP。需要远程访问时可使用单独授权的 Native HTTPS Ingress。

- 启用时按 [运维命令](COMMANDS.md#32-执行后端与-native-worker-运维) 准备通知组件，使用 `lb native-start` 和显式 ACK，核实 `native-status` 为 `ready` 后接入客户端。
- 状态管理使用 `native-status`。维护前暂停新作业，由原 owner 使用 `native-handoff` 替换 MCP 前台，确认同端口、原 Worker、原 jobId 和原截止时间。客户端重连后用原 jobId 对账。
- 正常 E2 停机使用 `native-stop`，紧急停机使用 `native-panic`。核实原代次关闭和终止回执后，可用 `native-jobs`、`native-job` 或受授权回环 `native-archive-mcp` 读取原归档。
- 停机、交接或回执未核实时继续冻结，由原 owner 按原 operationId 对账并保留证据。核实原代次关闭后，方可人工选择普通 Jobs。原作业不接管、不自动重放。

## 验收范围与已知边界

| 环境 | 已验证范围 |
| --- | --- |
| 原生 ARM64 / systemd 245 | Native Private 与 Shared（Group Read、Trusted Group）隔离。独立 Private 工作区另完成跨设备 Tailnet Serve 和非 Tailnet 公网 Funnel 端到端实机验收（11/11 PASS），包含在途作业交接、撤路和停机后只读归档。 |
| Ubuntu 24.04 ARM64 / systemd 255.4 | QEMU TCG 裸测确认 systemd 接受 Worker unit 属性。全生命周期仍待原生硬件或 KVM 环境复验。 |

HTTPS 验收使用专用 daemon、独立授权与限时路由。生产部署支持范围仍以单独审批为准。OpenAI Secure MCP Tunnel 和 Gemini OAuth 不在本版支持范围内。

已知 P3 运维项：`native-https-ingress --archive-mode` 与 `native-archive-mcp` 的租期分别计算，路由显示的截止时间可能略晚于归档 MCP。后端停止后，Ingress 健康检查会自动撤路。两轮实测均主动撤路并从独立客户端复核不可达，自然到期时序尚未实测。

既有真机、官方 MCP SDK 和 ChatGPT 网页 EV-01/02/03 证据沿用原范围。历史完整串行验证为 2179 项，2172 通过、6 失败、1 跳过，退出码 1。已记录风险包括三项历史 CURRENT/LINKS 拒绝、v3 CURRENT/IDENTITY 拒绝和历史 after-publish 异常，启动仍可能失败并进入冻结。ESRCH 测试清理竞争已修复，x86_64 交叉编译用例在 ARM64 上按条件跳过。本版纳入固定分类的发布失败诊断，历史结果保持原样。
