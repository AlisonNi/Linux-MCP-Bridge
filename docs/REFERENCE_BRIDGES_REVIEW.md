# ShunCode 与 Arena 模型助手参考审查：RK3588 直连公网 MCP（2026-09-27）

> **分析/设计，不是公网部署记录。** 仅只读分析 Windows 工作区内两个发布包的可见文档/源码；没有运行其 EXE、解包私人数据或修改两个参考项目。当前 RK3588 服务按用户报告已停止；没有板上 cloudflared 安装/隧道/远程 MCP 验证。Linux 项目的权威进度以 `../PROJECT_PLAN.md` 为准。

## 1. 检查范围与证据

- `Shuncode/ShunCode/resources/app/{package.json,product.json}`：打包主程序 v1.132.0；`extensions/shuncode/package.json`：扩展 v0.7.6。重点只读 `extensions/shuncode/src/bridge-{server,mcp-transport,constants,route-token,route-token-storage,tunnel-lease,tool-dispatcher,access-controller}.ts`、`ide-tool-broker.ts`。这些是**发布包内可见源文件**，不能声称已审完 240 MB 的 EXE/全部打包 JS 或安全证明；扩展引用的 `app/src/bridge-http-router.js` 源文件未在当前发布包目录发现，不能断言其所有边界行为。
- `Arena模型助手带MCP以及指纹/使用说明.txt`、`assets/mcp-local-bridge.cjs`（434 行、服务版本 2.0.0）、`assets/FingerprintEnvironment.js`、`AuthBridge.js`、`PageBridge.js`；没有反编译 WinForms EXE，也没有读取 `数据/`、`模型归档/`、账号/Cookie。**浏览器指纹脚本不是 MCP 凭据/授权机制**。
- 当前项目 `src/{server,config,setup,audit,files,search,git}.cjs` 与自动化测试；板上用户已回传 Node24/arm64 13/13、check 通过，并通过交互式选项报告专用 loopback MCP 烟测 PASS 后停机。公网场景**未测**。

## 2. 真实实现模式与不可照搬之处

| 维度 | ShunCode 发布包 | Arena 模型助手发布包 | Linux 新项目现状/取舍 |
| --- | --- | --- | --- |
| 公网连接 | 扩展选择 cloudflared Quick、Named 或 ngrok；本地 MCP 先监听 loopback、校验本地健康，再启动隧道并识别 URL/edge 注册；有重连退避、停止清理、固定端点独占租约/孤儿进程校验 | 使用说明称本机随机 loopback 端口 + cloudflared Quick Tunnel，停服务时回收；JS 文件只实现本地服务，隧道生命周期在未反编译的 EXE 中，不能从 JS 推定细节 | **未实现/未部署公网**；优先保持板上 127.0.0.1，只在明确授权时将出站隧道指向它；不得复制 Windows 二进制 |
| 凭据/协议 | 16 字节随机路由 token（32 hex）存 VS Code SecretStorage、停机后可轮换，支持 Streamable HTTP 旧会话及较新的无 session 模式；Quick 场景启用 JSON POST 响应 | JS 由 EXE 经环境变量接收 64 hex token，`/mcp/<token>` 常数时间比对；Origin 拒绝、2 MiB body、16 会话/1h idle、DELETE 释放、GET 405；说明称每次启动令牌失效 | 32 字节 token/工作区存 owner-only 用户配置，默认只读、shell 不存在，JSON 响应、24 会话/30min idle；不要把私有长期 token 直接当公开身份，需独立短期公测身份/撤销；Quick 的 SSE 限制要求实测 Arena 客户端是否只靠 POST |
| Coding | 提示词和 IDE broker 表明有文件搜索、批量读/补丁、LSP、诊断、Git/终端、任务进度等；其默认 workspaceScope 可为 `device`，说明文本也指出 workspace 不是强硬隔离 | 文件读带 SHA 版本、查找/搜索；`write_text_file` 可**不传 expected_version 就覆盖**，`run_command` 以 Windows 用户运行不受沙箱限制；activity.log 的参数脱敏只按字段名，`command` 字符串不会自动过滤内部秘密 | 10 项已实现：find/search/分页读/强制版本写/精确补丁/Git 只读；命令未注册；保持逐工作区**硬隔离**与写入默认拒绝，后续加 `.gitignore`、批量读、C/C++/Python 诊断/LSP，不复制任意命令/可选版本覆盖 |
| 运营安全 | 启动前授权、健康检查、隧道 lease、退避/停止可借鉴；长会话保留适合暂停型客户端，但易耗尽容量，须有明确上限/关闭 | 工作区解析防越界，但 run_command 的 cwd 限制不等于沙箱；公网 bearer 地址泄露即权限泄露，现有日志会记录工具参数摘要 | 仅本机审计元数据，不记录 token/路径/正文；板上**源码目录 0707，src/test/docs 可被其他用户写入**，本机用户此前接受，但公网上线前必须重新评估恶意本机账号篡改风险 |

**重点结论**：两个参考项目确实采用“本机 MCP + 出站隧道 + 客户端持有凭据”的模式，不能由此推断原样复制就安全。Arena 的 Windows MCP 命令端点本身可用完整用户权限；ShunCode 的宽设备范围/LSP/任意终端依赖 Windows/IDE，Linux Coding 版只吸收可验证的生命周期、MCP 兼容和工具体验设计。

## 3. 推荐 RK3588 → 云端 Arena 拓扑（先测试后正式）

```text
Arena MCP 客户端
   ↓ HTTPS，按客户端能力配置独立认证
Cloudflare 入口（短期 Quick 公测；长期 Named Tunnel + Access）
   ↓ cloudflared 在 RK3588 主动出站（无路由器端口映射）
RK3588 127.0.0.1:6793 的 Linux MCP
   ↓ 仅专用无机密工作区；默认只读、shell 不存在
```

**先验证连接器能力**：当前 Agent Mode 已能访问用户提供的 Windows MCP 公网地址，但未被证明可在同一会话自动注册另一个 MCP 工具集。若本平台不能动态添加连接，需由用户在 Arena 客户端/MCP 设置中本地配置临时地址；或单独同意经安全私有渠道提供*一次性短期*凭据给助手进行 API 验证，验证后立刻禁用/轮换。**本阶段不索取或保存板上 token、URL，不在计划/日志/仓库放 bearer 地址。**

Quick Tunnel 官方文档：随机 `trycloudflare.com` 子域、测试用途、无 SLA、200 并发请求限制、**不支持 SSE** [1](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)。本项目 POST `enableJsonResponse: true` 和当前本机测试与旧 Windows MCP 兼容，但**未做跨 Cloudflare 的 MCP initialize/tools/list 实测**；若客户端要求 GET SSE，不用弱化鉴权来“修好”，应改用支持 SSE 的 Named Tunnel/客户端组合。

正式入口优先 Named Tunnel + Cloudflare Access 服务令牌等独立验证层。服务令牌需客户端每次请求发 `CF-Access-Client-Id`、`CF-Access-Client-Secret`；能否由 Arena 当前 MCP 客户端配置自定义 headers **尚未验证** [1](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)。若不能，不能假称 Access 可用。Cloudflare 官方提供 Linux ARM64 `cloudflared` 下载 [4](https://developers.cloudflare.com/tunnel/downloads/index.md)，但**本板未检查/安装**；需用户另行同意、校验来源与哈希、手动用户目录安装，不用 sudo/系统服务作为默认步骤。

## 4. 必须先解决的安全与工程门槛

1. **公网权限隔离**：只用无机密测试根；公测凭据与当前私有配置中的长期 token 分开、可单独 `disable/rotate`，只读、shell=false；现有 `init` 只创建一个工作区，需开发经测试的新增/独立配置流程，不手工覆盖现有 CFG。未经本机授权不启用写入。验证 POST/DELETE、Origin 拒绝、错误状态、越界/符号链接/版本冲突不泄漏 URL。
2. **本机代码可信度**：板上项目/src 等为 `0707`，同机其他用户能替换将要由 `cat` 运行的服务代码，甚至诱导读取 owner-only token。用户允许此权限用于本机试验，但**公网上线的风险等级不同**：建议在公网阶段前由用户明确同意收紧项目目录/源码的 group/other 写权限并复核依赖；若不愿意，必须另行知情决定是否仍仅做受限、无机密且短时的试验，不把它称为安全部署。
3. **泄漏控制**：URL 路径中的 token 是 bearer 凭据，可能进入客户端历史、调试日志、代理/CDN 请求记录；Cloudflare 在边缘终止 TLS，隧道随机域名不是访问控制。不可把完整 `/mcp/<token>` 写入 PROJECT_PLAN、错误、audit、cloudflared debug 日志、命令行参数或截图；密钥放用户私有配置，公测后失效。额外考虑以 header 或 Access 层认证，但必须先证明 Arena 客户端支持。
4. **生命周期/可靠性**：本地先 ready、再 cloudflared 出站；只解析不含 token 的主机名和边缘连接状态；公测仅 1 个隧道进程，退出时先停止隧道/再结束 MCP 或一起清理；任何未知状态先查 PID/监听/请求，不直接重开另一条公网通道。会话有上限且 DELETE；转发中断后不得盲目重发写请求。资源限制/超时/速率限制和审核公网日志（不含正文）需新增负面测试。
5. **客户端能力验证**：先 health（无 token 的最少元数据）、然后用已授权短期凭据进行 initialize/tools/list/只读路径；确认 JSON POST、可选 GET/SSE、DELETE、重连/会话限制；Windows SSH 本地转发作为另一个验收目标**随后再做**。只读 smoke 通过不代表真实项目写入、Git/LSP 或远程任务已授权。

## 5. Coding 优先的实施顺序

- P0 已完成：板上 10 工具/13 自动测试，用户报告本地 10 工具只读 smoke；服务已停。没有远程部署。
- P1 **只在 Windows 新 Linux 项目目录开发/测试**：独立短期公测配置/撤销、公开场景权限/本机目录检查、无令牌日志、健康/限流/中止/会话用例与 `cloudflared` 启停方案；绝不修改两个参考发布包或原版 LocalBridge。
- P2 用户单独同意后手动板上安装并验证官方 ARM64 cloudflared，传增量文件且逐项哈希与 Node24 回归，不覆盖现有板上配置/审计；先本机只读，再短时 Quick Tunnel 公网只读烟测，立即停机/撤销。
- P3 如长期使用，先确认 Cloudflare 账号/域名、Access 与 Arena 自定义 headers 能力，再考虑 Named Tunnel；同时按 C/C++/Python 工作流增强 `.gitignore`、正则/批量读、Git 只读、clangd/pyright 或等价诊断探针。通用任务须板上本机逐工作区明确授权，不能引入参考项目的任意 shell。
- P4 Windows SSH `-L` 本机客户端连接验收（仍需要用户手动操作）。

## 6. 当前需要用户决定（不执行任何联网/权限变更）

A. 是否允许只在 Windows 新 Linux 目录先开发并测试 **公测专用短期凭据/只读暴露门槛与 cloudflared 启停方案**？B. 公网试验前是否愿意手动收紧板上项目目录权限，还是仅在承担风险条件下进行无机密短时试验？C. Arena 平台能否在 MCP 客户端设置中私密添加临时服务（含 header），或需要讨论一次性凭据交付？这些问题解决前不启动公网。
