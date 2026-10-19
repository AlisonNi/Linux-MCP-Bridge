# 2026-10-14 公网隧道无法接入：定位与修复

## 现场证据

- 用户服务处于 active，127.0.0.1:6793 已监听；实际 /healthz 返回 200，两个工作区均无运行中作业。MCP 运行层已经启动。
- 既有隧道循环 reconnecting，记录 CLOUDFLARED_EXITED_1 或 TUNNEL_START_TIMEOUT，缺少具体网络错误。早先注册后也出现 degraded。
- 独立、限时诊断捕获 QUIC 的 `failed to accept QUIC stream: timeout: no recent network activity`；同一进程回退 HTTP/2 后注册成功，强制 HTTP/2 也成功。QUIC 的一次连通性探测 PASS 不能证明后续流稳定，不能简单断言 UDP 完全被封锁。
- 原包裹层在 90 秒启动超时后终止 cloudflared；auto 模式有机会尚在 QUIC 退避、未完成 HTTP/2 回退就被外层重建。Cloudflare 官方说明 auto 会在 QUIC 重试后回退 HTTP/2，两者分别需要 UDP/TCP 7844。[官方排障](https://developers.cloudflare.com/tunnel/troubleshooting/)
- 服务已配置 HTTP(S)_PROXY，但旧 Node fetch 默认未启用环境代理，和 Python 客户端的出站路径不同，可能把客户端可访问的入口误报为自检失败。Node 24 支持 NODE_USE_ENV_PROXY 和 setGlobalProxyFromEnv。[Node 24.21 文档](https://nodejs.org/download/release/v24.21.0/docs/api/http.html)
- 新域名刚创建时，本机系统 DNS 短暂 ENOTFOUND，两个公共 DoH 查询已经返回记录；正常解析与代理路径随后恢复。保持同一个新地址完成验证，没有更改系统 DNS、代理服务或防火墙。

## 代码修复

1. scripts/lb 默认传输选择 **http2**，不再先等待当前链路不稳定的 QUIC。支持本机 LB_TUNNEL_PROTOCOL=http2|auto|quic 覆盖，输入校验后写入生成的用户服务；远端 MCP 不能修改这个选项。
2. Tunnel 暴露配置协议、实际协议和安全诊断；auto 默认启动宽限改为 180 秒，显式协议仍 90 秒。保留 cloudflared 自身回退和管理器的异常退出退避，不因健康请求失败就更换地址。
3. 诊断仅输出预定义 code/message/recovery，区分 QUIC、TCP 7844、DNS、Quick API、代理、限流和 TLS 证书错误。原始日志仍只在内存；不将日志中的 URL/令牌/凭据写入状态、审计或终端。
4. 生成的用户服务启用 NODE_USE_ENV_PROXY=1；直接运行 bridge 主程序时，支持的 Node 版本也在请求前启用已有环境代理。使用原有代理配置与 TLS 验证，不降低证书校验。
5. start 先报告 MCP 本地监听，等待公网健康检查通过才输出可接入提示；等待截止仍失败时返回非零，保留本机服务用于诊断/自动恢复，避免误报公网启动成功。status 显示协议、重试次数、安全诊断和自检原因；url 对尚未通过自检的已注册地址给出提示。

## 实际恢复与验证

确认没有用户作业后，已按用户此前的四小时授权重启两个原有工作区；权限仍为 commands=true、shell=false、write=true，未扩大目录或开启宿主执行。

- 新服务 PID 24302，协议配置/实际均 http2，状态 running、health=healthy、retryCount=0。
- 新公网期限 **2026-10-15 01:08:15 Asia/Shanghai**（状态中的 2026-10-14T17:08:15.804Z 为 UTC）；这是本轮启动的四小时期限，不代表永久入口。
- 两个工作区都通过真实公网 MCP 初始化、16 工具发现、agentExperienceVersion=3、run_command 沙箱 printf 验证和关闭会话后的 get_command_output 查询；exitCode=0。
- 全量 npm test **110/110 通过，fail=0、skipped=0**；包含新增 HTTP/2、日志分片/诊断脱敏、原进程协议回退、CLI 健康就绪/失败返回码/本机协议覆盖回归。npm run check、git diff --check 通过。
- 完整凭据地址只保存在私有文件：mcp-url.txt 对应 Projs、mcp-model-test-url.txt 对应 model-test；arena-mcp-url.txt 兼容入口和 Python 客户端私有连接状态同步更新。均位于 ~/.local/state/localbridge-linux，URL 未写入仓库。

## 下次接入

当前服务已启动，直接在私人终端执行 scripts/lb url，选择相应工作区的完整最新地址，更新 Arena/ChatGPT 客户端。Quick Tunnel 重启后旧域名不能复用；添加/刷新 MCP 后先调用 connection_info/workspace_info。

以后常规启动仍为 scripts/lb start --public 4，默认使用 HTTP/2。需要比较协议时可在板端使用 LB_TUNNEL_PROTOCOL=auto scripts/lb start --public 4；这一环境选项会写入该次生成的服务。已有服务运行时先确认作业再重启，不将重复重启作为健康失败的默认处理。

HTTP/2 仍依赖 TCP 7844，不能修复全部网络故障。Quick Tunnel 无长期可用性保证；固定 HTTPS 入口仍是后续方案。Linger=no 的登录会话生命周期限制也仍存在，本次未更改该系统设置。本文 PID/截止时间是恢复快照，以当前 scripts/lb status 为准；真实网页会话由用户下一轮验收。
