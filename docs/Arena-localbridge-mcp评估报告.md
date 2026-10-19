# localbridge-linux（v0.5.2-dev）MCP 远程 coding 体验评估

> 测评时间：2026-10-14 03:20–03:35 UTC（北京时间 11:20–11:35）
> 测评方式：黑盒。从 Arena 沙箱（美国）经 Cloudflare quick tunnel 访问板端 MCP，用 `arena-mcp.py` 的 `Client` 在**单会话内**连续调用，逐项记录响应结构与耗时。
> 覆盖：**16 个工具全部实际调用**，共约 110 次调用，分 A（协议/读）、B（写/补丁）、C（命令沙箱）、D（凭据/边界）、E（并发/取消/搜索/Git）五组。写入/命令全部限定在 `temp/.mcp-eval/`，测评结束已删除并验证。
> 插曲：D 组进行中隧道失效，第 3 个域名 2 分钟内 NXDOMAIN；第 4 个域名恢复后 `runtimeInstanceId` 已变（7b22429b → c7b1f4bc），之前约 12 条作业历史全部丢失——正好印证了 `commandPersistence: memory` 的代价。

---

## 1. 总评

**设计方向是对的，安全性和"可恢复性"做得相当成熟；短板集中在三处：吞吐（每条命令至少 2–3 个往返）、硬件不可达（沙箱内没有 NPU/摄像头/GPU 设备节点）、传输层不稳定（quick tunnel 一小时换了 3 个域名）。** 对于这块板子上的项目（imx415 告警、YOLO/RKNN、语音、机器人）来说，第二点是真正的拦路虎：能编译，不能跑。

| 维度 | 评分 (5) | 一句话 |
|---|:-:|---|
| 协议 / 元数据 | 4 | annotations、`instructions`、structuredContent 都有；参数描述几乎全空，无 outputSchema，无 resources/prompts |
| 读文件 | 4.5 | 整文件 SHA-256 版本号 + 行/字节双分页 + 二进制/超长行保护，很扎实 |
| 写 / 补丁 | 4 | STALE_FILE / PATCH_CONFLICT / dryRun / 原子写且保留 mode；缺 mkdir、报错不说哪个 hunk 失败 |
| 命令执行 | 3.5 | 作业模型可靠、退出码/超时/跨会话恢复都对；但 30 ms 的命令要 1.4 s 以上，stdout/stderr 混流，只留尾部 |
| 沙箱安全 | 4.5 | bwrap + PID/用户命名空间，HOME 只读，`.ssh` 不可见，路径穿越全部拒绝 |
| 沙箱可用性 | 2.5 | 无设备节点、后台进程随命令销毁、`/tmp` 不跨命令、网络与宿主共享 |
| 搜索 / 导航 | 3.5 | 有界搜索 + 跳过统计 + DEPTH_LIMIT 原因；`list_directory` 没有大小/时间，无树形 |
| Git | 2.5 | 只有 status/diff，没有 log/show/blame |
| 连接 / 传输 | 2 | 单次调用 RTT ≈ 330 ms 可接受；quick tunnel 频繁失效是最大的体验杀手 |

---

## 2. 实测数据

### 2.1 延迟
| 场景 | 实测 |
|---|---|
| `initialize` | 542 ms |
| 单会话内 `connection_info` ×8 | min 314 / **p50 337** / max 573 ms |
| 每次调用新开会话（`arena-mcp.py` 现状：initialize + initialized + call + DELETE） | **1.31–1.48 s** |
| `read_file` | 330–580 ms |
| `apply_patch`（2 hunks，含校验） | 340–350 ms |
| 一条 78 ms 的 `mkdir`：`run_command` 373 ms → 服务端建议 `nextPollAfterMs: 1000` → `get_command_output` 340 ms | **最少 ≈ 0.7 s，按建议轮询 ≈ 1.7 s** |
| 1.7 s 的环境探测命令 | 3 次轮询，墙钟 3.5 s |

结论：服务端本身很快（命令 24–78 ms 完成），时间都花在往返次数上。

### 2.2 读文件 `read_file`
- 返回 `version`(sha256) / `bytes` / `totalLines` / `startLine` / `endLine` / `hasMore` / `nextStartLine`，**分页读取时 version 仍是整文件哈希**（已验证两页相同）→ 可直接用于后续 patch。✅
- `maxBytes` 按行边界截断；首行超过 `maxBytes` 时返回 `LINE_LIMIT`，不会死循环。✅
- 二进制 → `FILE_LIMIT: text file required`；>4 MiB 拒绝；中文路径正常。✅
- 读目录 → 报 `FILE_LIMIT: regular file up to 4 MiB required`（错误码误导，应为 EISDIR）。⚠️
- `ENOENT` 与 `LINE_LIMIT` 的 `actionMayHaveCompleted: true` 不合理（只读操作不会"已完成"）。⚠️
- CRLF 文件原样返回 `\r\n`，但没有任何字段提示行尾类型。⚠️

### 2.3 写入 / 补丁 `write_file` / `apply_patch`
| 用例 | 结果 |
|---|---|
| 新建文件 `expectedVersion:"new"` | ✅ 返回 `version/bytes/created:true` |
| **父目录不存在** | ❌ `ENOENT`，不自动建目录，且没有 mkdir 工具 → 只能 `run_command mkdir -p`（多 2 个往返） |
| 对已存在文件用 `"new"` / 错误哈希 | ✅ `STALE_FILE`，recovery 文案清晰 |
| `dryRun` | ✅ 返回 `previousVersion / proposedVersion / bytesBefore / bytesAfter / hunksApplied` |
| 真实 patch | ✅ 返回新 `version`，无需再读一次 |
| oldText 出现 2 次 / 0 次 | ⚠️ 都是同一句 `PATCH_CONFLICT: oldText must match exactly once`，**不说是第几个 hunk、匹配了几次、在哪几行** |
| Tab vs 空格、LF vs CRLF | ❌ 严格字节匹配，直接 CONFLICT，无提示（LLM 最常犯的错） |
| 两个 hunk 区域重叠 | ⚠️ 顺序应用后第二个失配 → CONFLICT，错误信息看不出原因 |
| 空 oldText（想做插入） | ⚠️ `INVALID_PATCH_HUNK`，无 message、无 recovery |
| 覆盖一个 `chmod +x` 且有硬链接的文件 | ✅ 原子写（inode 变了，硬链接断开）但 **mode 700 保留** |
| 新建文件权限 | 0600（偏保守，Web/其它用户进程读不到） |
| 在工作区内写 `.env`、`id_rsa` | ❌ `PATH_DENIED: protected component`——安全考虑可理解，但项目里的 `.env.example` 这类文件也会被连坐 |

### 2.4 命令执行 `run_command` + `get_command_output`
板端环境（沙箱内视角）：**Embedfire LubanCat-5 V2 / RK3588，Ubuntu 20.04.6，kernel 5.10.160，8 核 8 GB**；`gcc g++ cmake make git curl wget ssh node24` 可用，`clang ninja rg fd jq docker` 没有；`python3` = 3.8.10，沙箱内 `import numpy` 失败（若项目依赖 venv/conda，命令里必须显式 `source`）。

| 项 | 实测 |
|---|---|
| 作业响应 | `jobId / status / cwd / timeoutSeconds / sandboxed / executionMode / completed / nextPollAfterMs / nextAction` ✅ |
| 完成响应 | `exitCode / signal / reason / elapsedMs / output / outputTruncated / totalOutputChars / startedAt / endedAt / success` ✅ |
| 非零退出 | `exit 3` → `exitCode:3, success:false` ✅ |
| 超时 | `timeoutSeconds:2` 跑 `sleep 10` → 2010 ms 后 `status:killed, signal:SIGTERM, reason:timeout`，已产生的输出保留 ✅ |
| stdin / TTY | stdin 立即 EOF，`not a tty`，`TERM=dumb` ✅（不会卡交互） |
| 环境变量 | 仅 13 个，PATH 含 `~/.local/opt/node-v24.21.0`；`cd`/export 不跨命令（已声明） |
| **stdout / stderr** | **混在一个 `output` 里**，无法区分编译告警与程序输出 ⚠️ |
| **大输出** | 30000 行 `seq`（168 905 字符）→ `outputTruncated:true`、`totalOutputChars` 如实，但只保留**尾部** 64 KB，开头丢失（编译的第一个 error 恰好在开头）⚠️ |
| 后台进程 | `nohup sleep 30 &` 随命令结束被回收，下一条命令 `pgrep` 看不到 → **无法常驻服务** ❌ |
| 并发上限 | 第 5 条并发命令 → `BUSY: 4 running commands maximum`，recovery 提示查现有作业勿重复启动 ✅ |
| `cancel_command` | 运行中 → `cancelRequested:true, status:stopping`，随后 `killed / SIGTERM / reason:cancelled`；对已结束作业调用 → `cancelRequested:false, status:exited`（幂等，不报错）✅ |
| 错误 jobId | `JOB_NOT_FOUND`，recovery 明确提到核对 `runtimeInstanceId` ✅ |
| `list_commands` | 运行中优先，字段与 `get_command_output` 一致但不含 output ✅ |
| `allowUnsandboxed:true` | **静默忽略**（`executionMode` 仍为 sandbox，pid1 仍是 bwrap）；建议在响应里回显 `ignoredFields` ⚠️ |
| `cwd: ".."` / 绝对路径 | 均 `PATH_DENIED` ✅ |

### 2.5 沙箱边界（bwrap）
| 项 | 实测 | 评价 |
|---|---|---|
| PID 1 | `bwrap`，独立 PID ns，`NoNewPrivs=1`，`Seccomp=0` | 👍（可考虑加 seccomp） |
| uid | `uid=1000(cat) groups=1000,65534(nogroup)`，`uid_map` 为 `1000 0 1`，`/` 显示为 `nobody` | 嵌套用户命名空间（宿主 root 未映射）。**已核实**：文件工具与沙箱命令创建的文件 uid 一致（均 1000），宿主侧 owner 不会错乱 |
| 工作区 | 可写，包括同级其它项目目录（`code/` 也能 touch） | 符合声明，但"误伤邻居项目"没有保护 |
| HOME | 只读；`~/.ssh`、`~/.netrc`、`~/.git-credentials`、`~/.aws`、gh/docker 配置全部不可见；`~/.bashrc`、`~/.gitconfig`、`/etc/passwd` 可读，`/etc/shadow` 拒绝 | 👍 |
| localbridge 自身 | 数据目录只露出 `skills/`，配置目录被空 tmpfs 遮蔽，**沙箱内 grep 不到 64 位 token** | 👍 token 不泄漏 |
| 进程 | `/proc` 只有 4 个 PID（bwrap/bash/ps/head） | 👍 PID 隔离 |
| `/tmp`、`/dev/shm` | **已验证**：上一条命令写的 `/tmp/marker` 下一条命令读不到 → 每条命令独立 tmpfs | 需要在文档里明说 |
| 设备 | `/dev` 只有 null/zero/random/pts 等；**无 `/dev/rknpu*`、`/dev/video*`、`/dev/dri`、`/dev/mpp_service`、`/dev/rga`** | ❌ RKNN、MPP、摄像头、GPU 路径全部跑不了 |
| 网络 | 与宿主共享：外网可达、DNS 正常；`curl 127.0.0.1:6793` 与 `:20241` 返回 HTTP 404（宿主上的 HTTP 服务可达，含 localbridge 自己） | ⚠️ 残余风险：无鉴权的本地服务（如 CUPS 631）可被沙箱内命令访问；localbridge 因需 token 路径且 token 不可读，暂无实际暴露 |
| `.env` 边界 | **不一致已证实**：shell 里可以 `printf > .env && cat .env`，而 `read_file` 对同一文件 `PATH_DENIED`，`search_files` 静默跳过（不计入任何 skipped 统计） | ⚠️ 保护只约束文件工具，不约束 agent；至少要在 search 结果里给 `skippedProtected` 计数 |

### 2.6 协议层
- `initialize`：`capabilities.tools.listChanged:true`，**`instructions` 写得很好**（STALE_FILE、completed=true、nextPollAfterMs、不要重放、用户语言汇报）。
- `resources/list`、`prompts/list`、`resources/templates/list` → `-32601 Method not found`。项目计划、AGENTS.md、Skills 很适合作为 resources 暴露。
- 所有工具都有 `readOnlyHint / destructiveHint / idempotentHint / openWorldHint`。👍
- **inputSchema 参数描述几乎全部缺失**（16 个工具只有 `get_skill.file` 和 `run_command.allowUnsandboxed` 有描述）；无 `outputSchema`（但实际返回了 structuredContent）。
- 错误统一走 `structuredContent.error {code, message, recovery, actionMayHaveCompleted}`，这是全场最值得点赞的设计；只是部分 code 的 `recovery` 是通用占位句。

### 2.7 搜索 / 导航 / Skill
- `find_files`：`visited: 8159` 深度 4 的扫描在数秒内返回，`truncated + reason: DEPTH_LIMIT` 诚实。👍
- `search_files`：返回 `skippedLarge / skippedBinary / visited / truncated / reason` 👍，命中带 `before/after` 上下文数组；`contextLines` 上限 3 略小。**全工作区搜 `TODO` 5.6 s 后 `TIME_LIMIT`，只访问了 975 个文件**——大工作区必须用 `path`/`include` 收窄，否则结果不完整但 agent 容易误以为搜全了。灾难性正则 `(a+)+$` 0.6 s 返回，时间限制有效。
- `list_directory`：只有 `name/type`，**没有 size / mtime / symlink 标记**，无递归/树形。
- `list_skills` / `get_skill`：清楚区分"Skill 是说明不是工具"。👍 但 `rk3588-safe-edit` 实际内容只是 4 行通用流程，和 `instructions` 重复。
- `git_status` / `git_diff`：返回 porcelain 文本 + `clean` 布尔，可用但很薄（没有 `--stat`、文件列表、`git log`）。沙箱内 `run_command git log/commit` 完全可用且 committer 身份已配置——即工具层的"只读 Git"不构成边界，agent 照样能提交，这点应在文档里说清。

---

## 3. 问题与修改建议（按优先级）

### P0 —— 决定"能不能在这块板子上干活"
1. **设备直通白名单（opt-in）**。在本地配置里按工作区声明 `--dev-bind` 列表（如 `/dev/rknpu0 /dev/mpp_service /dev/rga /dev/dri /dev/video* /dev/dma_heap /dev/snd`），只允许所有者在板端开启，远程不可改；并在 `workspace_info.commandSandbox` 里列出实际直通的设备，让 agent 知道能不能跑推理。没有这一条，所有 RKNN/MPP/摄像头项目都只能"编译通过"。
2. **常驻作业**。给 `run_command` 加 `detach:true`（生命周期 ≤ maxTimeoutSeconds，`list_commands` 可见、`cancel_command` 可杀），或单独的 `start_service/stop_service`。否则 RTSP 服务、ROS2 节点、SRS 推流这类"起服务 → 另一个命令去验证"的流程做不了，只能塞进一条 600 s 的命令。
3. **换掉 quick tunnel**。本次会话 1 小时内 3 个域名、2 次 NXDOMAIN 导致中断。建议 named tunnel（固定域名 + token 轮换解耦）、Tailscale/ZeroTier 或 frp；至少让服务端在隧道重建时主动输出新 URL，并让客户端把 `Name or service not known` 翻译成"隧道已失效，请重启 cloudflared"。

### P1 —— 吞吐与易用性
4. **同步等待选项**：`run_command` 加 `waitMs`（如最多 10 s，命令结束就直接返回完整结果），`get_command_output` 支持长轮询 `waitMs`；首个 `nextPollAfterMs` 从 1000 改为 200 并指数退避。预计 90% 的命令从 2–3 个往返降到 1 个，整体编辑-编译循环提速 40% 以上。
5. **补齐文件原语**：`write_file` 加 `createParents:true`；新增 `mkdir` / `delete`（限工作区、需确认或 dryRun）/ `move`；`list_directory` 返回 `size / mtime / isSymlink`，加 `recursive`+`maxDepth` 或单独 `tree`。
6. **命令输出**：拆 `stderrTail`（或在 output 里打标记）；保留 **head + tail**（`headChars`/`tailChars` 各自可配）；大输出可选 `logPath` 落到工作区文件；`outputTruncated` 一律如实置位。
7. **apply_patch 诊断**：失败时返回 `hunkIndex / matchCount / candidateLines`；`read_file` 返回 `lineEnding: lf|crlf`，`apply_patch` 支持 `normalizeLineEndings` 与 `ignoreLeadingWhitespace`（默认关）；重叠 hunk 单独报 `PATCH_OVERLAP`；空 oldText 的 `INVALID_PATCH_HUNK` 补 message/recovery（"插入请用锚点文本"）。
8. **补 schema 描述**：给每个参数写 description（`endLine` 是否含端点、`maxBytes` 与行的关系、glob 语法、`include` 语义、`cwd` 规则），加 `outputSchema`。这是提升各家模型一次调用成功率最便宜的手段。

### P2 —— 打磨
9. 错误码：读目录 → `EISDIR`；只读操作与 `ENOENT` 的 `actionMayHaveCompleted` 应为 false；`LINE_LIMIT`/`INVALID_PATCH_HUNK`/`FILE_LIMIT` 给专用 recovery。
10. 受保护文件名策略可配置（例如允许 `.env.example`、`*.pub`），错误信息点明命中的规则；**已证实沙箱内 `cat .env` 可读而文件工具拒绝**——要么把同样的规则加到沙箱挂载（`--ro-bind`/遮蔽），要么在文档里明确这只是"防误读入上下文"而非安全边界，并让 `search_files` 返回 `skippedProtected`。
11. 新建文件按 umask（0644）而非 0600，或提供 `mode` 参数。
12. Git：补只读的 `git_log / git_show / git_blame`，`git_diff` 加 `stat:true`（hooks、external diff 继续禁用）。
13. 网络：提供 `--unshare-net`（或 allowlist）选项——沙箱内已验证能访问宿主 loopback 上的 HTTP 服务；token 文件本身不可读（已验证），但其它无鉴权本地服务仍暴露。
14. 把项目计划/AGENTS.md/Skill 作为 MCP resources 暴露，并提供一条 "standard workflow" prompt。
15. 作业历史持久化：服务重启后 `list_commands` 清零（本次实测），建议把作业元数据 + 输出尾部落盘（SQLite/JSONL），重启后仍可查，`recovery` 文案才真正成立。
16. `arena-mcp.py` 客户端侧：每次调用新开会话多花 1 s，建议加 `--batch`（stdin 多行 JSON，同一会话顺序执行）或本地常驻小进程复用 `Mcp-Session-Id`。

---

## 4. 补测结果（隧道恢复后完成）
| 项 | 结果 |
|---|---|
| 并发上限 | 第 5 条 → `BUSY: 4 running commands maximum` ✅ |
| `cancel_command` | SIGTERM、`reason:cancelled`、对已结束作业幂等 ✅ |
| bogus jobId | `JOB_NOT_FOUND` + 核对 runtimeInstanceId 的 recovery ✅ |
| 凭据可见性 | `.ssh/.netrc/.git-credentials/.aws/gh/docker` 不可见，localbridge token 不可读 ✅ |
| `/proc` | 仅沙箱内 4 个进程 ✅ |
| loopback | 宿主 127.0.0.1 HTTP 服务可达（404）⚠️ |
| `.env` | shell 可读写、文件工具拒绝、search 静默跳过 ⚠️ |
| `cwd` 逃逸 | `..` 与绝对路径均拒绝 ✅ |
| `allowUnsandboxed:true` | 静默忽略 ⚠️ |
| `search_files` | 全工作区 5.6 s 触发 `TIME_LIMIT`，正则有时限 ✅/⚠️ |
| `git_diff` | 可用，返回 `diff` + `clean`；沙箱内 `git log/commit` 不受限 |
| 服务重启 | `runtimeInstanceId` 变化，作业历史清零（内存持久化）⚠️ |

## 5. 收尾
测试目录 `temp/.mcp-eval/` 已通过 `run_command rm -rf` 删除，并用 `list_directory` 确认 `ENOENT`；`list_commands` 无运行中作业。板端无残留。
