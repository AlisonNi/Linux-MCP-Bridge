# Arena Max 远程开发：先接入体验

更新：2026-10-14，Asia/Shanghai。当前优先级是让 Arena 的 Agent 可靠使用现有 MCP，不等待完整 Runtime 改造、不拟定业务测试目录。

## 已核验的产品边界

用户使用的是 https://arena.ai/agent。Arena 官方发布了 Agent Max 路由，并要求在 Agent Mode 中选择 Max；路由由 Arena 提供，本项目不复制模型池。[官方发布](https://arena.ai/blog/max-router-tops-agent-arena)

官方帮助明确 Agent Mode 有 Bash/沙箱能力。本次未查到任意自定义 MCP 的公开添加流程；这不证明某账号没有该入口，不能据此编造按钮或承诺自动注册成功。[官方帮助](https://help.arena.ai/articles/5432423882-how-to-use-agent-mode)

## 接入路径

ChatGPT 网页 Chat 插件使用同一服务，直接添加完整 URL；无需 Python 适配。两端的命令权限和迁移规则见 [共用 MCP 指南](CHATGPT_ARENA_MCP.md)。

### 账号已有 MCP 入口

在现有入口中添加本项目的完整 MCP 地址，传输为 Streamable HTTP。完整地址包含 bearer 凭据，只从本机私有终端或私有连接文件复制到你选择的客户端，不写进仓库、公开聊天或截图。

连接后先请求 connection_info/workspace_info。本轮更新部署后的 connection_info 返回 agentExperienceVersion=8，同时记录 buildInfo.sourceId；workspace_info 返回实际 root 和路径约定。应看到远端 RK3588 的工作区，不把 Arena 的本地沙箱视作开发板。

### 没有 MCP 入口：通过 Agent Bash 调用

上传 scripts/arena-mcp.py 到 Arena 对话。它只使用 Python 标准库，作为 MCP HTTP 客户端运行；这条路径是经 Bash 调用远端工具，不等同于将工具原生注册进 Arena。

连接地址通过脚本 stdin 或仅该客户端可读的私有文件传入。不要把地址放进命令行参数或打印。客户端会把地址存到自己的 owner-only 状态目录，之后每次命令新建/关闭 MCP 会话，远端作业仍可按工作区恢复。

```bash
# URL 从私有输入送入；不要将实际 URL 写在此处的命令文本中。
chmod 600 /path/to/private-mcp-url.txt
python3 arena-mcp.py connect --url-file /path/to/private-mcp-url.txt
python3 arena-mcp.py info
python3 arena-mcp.py tools
python3 arena-mcp.py call list_directory --args-json '{"path":".","limit":30}'
python3 arena-mcp.py call run_command --args-json '{"command":"pwd; uname -s","timeoutSeconds":30,"waitMs":2000}'
# 使用返回的 jobId，直到 completed=true，核对 exitCode。
python3 arena-mcp.py call get_command_output --args-json '{"jobId":"返回的jobId"}'
```

文件读写和 Git 通过同一 call 命令使用 tools 返回的实际 schema。read_file 的 SHA-256 version 原样保留，用于下一次 write_file/apply_patch。不要拿示例 jobId 或旧文件版本执行真实操作。

新客户端可用 batch 在同会话顺序执行 JSONL，减少重复握手；最多 64 次/5 MiB，首错停止且不重试。已有 call 仍每次独立会话。示例与限制见当时的「本轮反馈处理记录」（该文件后续已从仓库移除；现行 batch 限制以本页上文与 `docs/COMMANDS.md` 为准）。

Arena 沙箱需要允许向该 HTTPS 端点出站，并允许执行 Python。只有在用户自己的 Arena 会话中调用成功，才能称为 Arena 端到端已接通；板端健康/本机 MCP 成功只是接入前置证据。

## 可复制的首条任务提示

> 这次任务在远程 RK3588 上进行，Arena 自己的 Bash 是连接工具所在的客户端环境。请先用已连接的 MCP（没有原生入口时用我上传的 arena-mcp.py）调用 connection_info、workspace_info 和工具列表，确认远端工作区及权限，然后按我的自然语言任务继续开发。路径相对于工作区 root。修改前读取最新文件版本，优先局部补丁；保留已有修改。Shell 返回 jobId 后持续查询到 completed=true，并报告 exitCode 与实际结果。切换模型或重连后先列作业，不重复启动结果未知的命令。遇到权限、路径、版本冲突时按返回的恢复说明处理。不要把 Arena 本地修改或未完成的远端命令报告成任务完成。

## 本轮 Agent 体验改进

- 最新版本8增加受限结果归档/中段分页与确认终态恢复（进程不保活）；版本7补充版本覆盖范围、参考脚本身份与空页/参数提示；继续统一读取/搜索 BOM 并增加请求审计关联；保留 BOM、Git 字面路径并提供启动源码指纹；继续严格拒绝未知字段并规范化校验错误，补齐日志截断/Git/取消语义与暂存约定；本轮基于 Arena 和 ChatGPT 两份报告，见 [双报告核查与复测](DUAL_AGENT_REVIEW_2026-10-15.md)。
- 工具返回结构化结果，同时保留原有文本 JSON，兼容现有客户端。
- 连接信息提供 runtimeInstanceId，区分进程内存与resultArchive；同工作区共享，启用私有归档后可恢复确认结果，不能声称进程跨重启存活。
- 工作区返回 root、相对路径规则、真实 Shell 边界及并发配额。
- 指令仅介绍当前启用的能力；桌面关闭时不占用桌面操作说明。
- 命令返回 completed/success/nextPollAfterMs、cwd 和时间，避免把“已启动”当成“成功”。
- 错误返回稳定 code、恢复建议与动作结果是否可能不确定；旧文本错误仍保留。
- 修正读输出/列命令的只读注解，以及 tailChars=0 的行为。
- 会话清理不回收正在处理请求的会话，并计算尚未完成的初始化数量。

## 暂不阻塞体验的后续项

固定 HTTPS/命名隧道（用户明确排最后）、生产进程跨重启保活、严格隔离 Worker、设备状态工具和结构化任务进度工具。本机独立worker原型已有scripts/lb worker-check，未接生产MCP。受限日志分页和确认结果恢复已实现，见COMMANDS.md。先前新增的 device/execution/tasks 模块仍未注册到 MCP，不算已交付能力。命名隧道有代码草案但没有域名/凭据部署或端到端验证。

Quick Tunnel 是临时入口，重启换地址且不支持 SSE；当前服务使用 JSON POST。固定入口继续保留为后续目标。[Cloudflare 文档](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

入口失效或组合工具调用内部失败时，按 [共用恢复流程](CHATGPT_ARENA_MCP.md#隧道或连接器失败后的恢复r4) 更新端点、核对runtime/source并先查询原作业，不重放结果不确定的命令。


## R5：保留关联信息并等待完整输出（helper 1.2）

本轮MCP体验版本仍6；客户端脚本应重新上传，单独核对版本。R5是项目迭代编号，不能要求服务器一定回报7。

```bash
python3 arena-mcp.py --version
python3 arena-mcp.py call connection_info --raw-result
# 从一次 run_command 的结果取得 jobId，使用原ID查询，不重新提交命令。
python3 arena-mcp.py wait JOB_ID --max-wait-seconds 60 --raw-result
```

call/batch默认保持简化输出，只有--raw-result保留整个MCP信封及_meta。wait只打印最后一次查询，成功完成退出0，作业/工具/客户端错误退出1，仍运行且预算到期退出2；退出2不取消作业，可继续wait同jobId。网络超时/会话清理可能额外耗时。检查completed及真实exitCode，不能因部分标记出现就认为SHA或日志已完整；有截断标志时完整执行也不代表日志完整。

若下一轮只允许/tmp写入，应先由owner配置独立、私有、可跨文件工具与命令访问的QA workspace。现代码支持指定/tmp子目录绑定，但这不意味着远端Agent可自行扩大共享范围或跳过公网预检；未授权入口前，BOM/写入/Git正向验收继续标未测。


## R6 验收身份说明

服务体验版本7，helper仍1.2。每轮改动未必触及服务器：脚本/测试/文档改变时，服务sourceId与16工具schema可能保持相同。先看buildInfo.sourceScope，再按artifacts.pythonClient和上传副本--version核对相应组件。临时实例全链路回归不等于网页已验收；仍需owner授权独立QA工作区后，用文件工具、Git工具和多个命令持续操作同一项目。

## 当前本机验证与诊断（helper1.3 / 体验8）

```bash
python3 arena-mcp.py --version
python3 arena-mcp.py diagnose
```

diagnose只读检查身份/工具/预期ENOENT/requestId及已有作业，不提交、重放或取消命令；优先读取领域error.code，外层通用分类保留供对照。脚本重新上传后确认1.3；新服务体验8需在用户允许的维护窗口启用，本轮未重启线上服务，不能把磁盘新版本当在线版本。

已准备私有QA但用户明确保持停用；仅本机scripts/lb qa-check ID验收，不让网页改写业务root替代授权。公网网页待后续用户启用QA后验证，参见[本轮记录R25–R28](DUAL_AGENT_REVIEW_2026-10-15.md)。
