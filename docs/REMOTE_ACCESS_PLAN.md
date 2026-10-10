# RK3588 安全远程接入方案（Arena 直连公网隧道评估优先，未执行）

> 用户已明确要求先仔细参考 `Shuncode` 与 `Arena模型助手带MCP以及指纹`，优先**评估 RK3588 直连公网隧道供云端 Arena 访问**，同时保留 Windows SSH 转发作为后续目标。详细对照与公网门槛见 `REFERENCE_BRIDGES_REVIEW.md`。当前仅分析和文档更新，**没有授权执行安装 cloudflared/启动公网/变更权限/分享 token**。

## 已验证与待确认

- 板上 Linux MCP 仅绑定 `127.0.0.1:6793`；用户报告在专用无机密工作区做过本机 MCP 10 工具/只读与拒绝越界烟测，随后 Ctrl+C 停止且 6793 无监听（无原始终端输出）。板上自动化测试 13/13 有详细终端输出。
- 目前**没有**运行中的板上服务、SSH 转发或公网入口；私有随机 token 保存在板上 owner-only 配置，不记入计划、仓库、聊天或命令输出。用户已明确两个目标都要：**先 Arena 助手连接板上 MCP**，随后 Windows 本机客户端也可连接。
- Windows 端已能 SSH/SCP 到板上；这不代表 Arena 助手从自身环境能直接 SSH 或访问 Windows 的 `127.0.0.1`。

## 方案 A：供 Windows 本机 MCP 客户端使用（用户要求保留，排在 Arena 直连之后）

用户本人在板上重新启动已配置的、仅监听 `127.0.0.1:6793` 的服务；在 Windows PowerShell 手动建立 `ssh -N -L 127.0.0.1:6794:127.0.0.1:6793 <board-ssh-host>`。Windows 本机 MCP 客户端连接 `http://127.0.0.1:6794/mcp/<private-token>`，token 由用户在本机私有渠道传给其客户端，不通过公开聊天/仓库/命令日志。Windows `6794` 只监听 loopback；SSH 加密 Windows→板的 LAN 链路。远程 MCP 客户端要支持 Streamable HTTP 和 bearer 路径、无浏览器 Origin；先用无 token 的 healthz、再用有权限的本机客户端做 initialize/tools/list/只读验证。测试后退出客户端、关闭 SSH 转发、在板上 Ctrl+C 停服务。

**此方式只让 Windows 上的客户端接入；不自动让 Arena 助手所在环境可达。** 如果要由 Arena 助手直接调用板上工具，需另行设计/授权跨越 Windows 公网 MCP 的安全代理或独立带鉴权的连接；不能假定 Windows `127.0.0.1:6794` 对助手可达。

## 方案 B：让 Arena 助手通过现有 Windows MCP 间接使用板上能力（需专门风险评审）

已只读列出当前 Windows `arena-local-mcp 2.0.0` 的工具名及 `local_status`：Windows Node v24.14.0，`run_command` 运行以当前 Windows 用户权限执行、**不受沙箱限制**的非交互 PowerShell，等待上限 30s、最多 4 个并发；**从未用它调用板上服务或传输板上 token**。若用户明确需要 Arena 助手直接 Coding，须设计不在工具参数/命令行/日志中暴露 bearer URL 的本地代理、进程边界、密钥保管及撤销机制，并逐项授权；现有 Windows MCP 公网命令工具不应被默认当作安全 HTTP 转发器。仍不得照搬无鉴权的 Windows UIA 任意命令端点。

## 历史备选：Arena 通过 Windows MCP 间接转发（当前不优先）

建议在不直接公开板上 MCP 的前提下，先设计一个仅限允许的只读 MCP 请求的辅助脚本（代码只放新项目目录、先测试），用户在 Windows 本地用 SSH `-L` 转发板上 loopback，board token 仅用户本人保存在 Windows 用户私有位置；Arena 通过现有 Windows MCP 的 `run_command` 调用**固定脚本**，helper 从私有位置读取 token 并调用转发的板上 MCP，响应不能包含 URL/token。此路线无需直接把板上 MCP 放公网，但现有 Windows run_command **本身还是通用、非沙箱 Windows 用户命令端点**：固定脚本无法技术性限制拿到 Windows MCP bearer 的其他调用者，扩大板上 token 放在 Windows 的风险。需用户明确接受后才能使用该工具；若要求强隔离则设计一个新独立的受限网关和独立鉴权，不能依赖现有 run_command。板上直接 Cloudflare 隧道是另一条路线，会形成公网入口并需要安全的凭据交付，**当前未授权**。

## 当前优先：RK3588 出站直连 Cloudflare（先分析/开发，未授权上线）

先做只读/无机密、独立短期凭据的 Quick Tunnel 测试设计；Cloudflare Quick Tunnel 不支持 SSE、无 SLA，只能在客户端确认 POST JSON 兼容后短时公测；长期优先 Named + Access（客户端 headers 能力待确认）。板上目录 0707 的同机篡改风险、公测凭据与私有 token 隔离、回收/审计/断连不重放是上线门槛。完整分阶段验收在 `REFERENCE_BRIDGES_REVIEW.md`。

## 不在当前范围

不自动启用 Cloudflare 公网通道、SSH 远程命令、板上通用 shell、真实工作区写权限或 X11 控制。目标已明确为 **Arena 助手优先，同时也要 Windows 本机客户端**。下一步是让用户确认是否授权**仅在 Windows 新 Linux 目录离线开发/测试公测门槛**，并询问权限与凭据交付方式；未运行任何服务或转发。
