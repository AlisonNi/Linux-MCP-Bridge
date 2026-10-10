# 远程命令执行（v0.2.0-dev）

> 对应 Windows 原版 `run_command` / `get_command_output` / `cancel_command`。状态：**板上 bubblewrap 沙箱版已通过 `npm test`（67/67）和 `npm run check`；bridge-check 尚未针对沙箱版重新执行**。本文不含、也不得写入任何 MCP URL 或令牌。

## 1. 开启与关闭（只能在板上本机执行）

- 默认开启（2026-10-08 所有者决定）：`init` 与 `add` 新建的**非公网**工作区为 `shell=true`、`write=true`；已存在的工作区保持原设置。`run_command` 默认在 bubblewrap 沙箱中运行：系统目录只读，只能写工作区和私有 /tmp，并隐藏 `~/.config/localbridge-linux`、`~/.local/state/localbridge-linux`、`~/.ssh`、`~/.gnupg`。这不是完整安全边界（网络未隔离，内核共享）。若板上没有 bubblewrap，命令默认被拒绝并返回 `SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED`；只有用户明确同意后，Agent 才会以 `allowUnsandboxed=true` 重新调用，此时以服务用户身份无沙箱运行。
- 开启：`node src/setup.cjs set-shell WORKSPACE_ID on`（会打印“不是沙箱”警告）。
- 关闭：`node src/setup.cjs set-shell WORKSPACE_ID off`。正在运行的命令会在约 3 秒内被终止（看门狗每 3 秒检查一次配置）；`disable` 或配置文件失效时同理。
- 只有**会话建立时**工作区已开启 shell，工具列表里才会出现这 3 个工具；开启后需要客户端重新 initialize 才能看到。
- 公网短时配置（`init-public`）仍然拒绝开启 shell。公网开放写入/命令属于后续阶段，需另行设计本机逐次确认和更强认证。

## 2. 工具

| 工具 | 说明 |
|---|---|
| `run_command` | 参数 `command`（≤16384 字符）、`cwd`（工作区内相对路径，默认 `.`）、`timeoutSeconds`（1–600，默认 60）、`allowUnsandboxed`（默认 false，仅在 bubblewrap 缺失且用户同意时设为 true）。在沙箱中用 `/bin/bash -c` 执行，立即返回 `jobId` 和 `sandboxed`（true 表示在沙箱内运行）。 |
| `get_command_output` | 参数 `jobId`、`tailChars`（默认 65536）。返回 `status`（running / stopping / exited / killed）、`exitCode`、`signal`、`reason`（timeout / cancelled / session_closed / revoked / bridge_stopped）、`elapsedMs`、输出末尾。 |
| `cancel_command` | 参数 `jobId`。先 SIGTERM 整个进程组，3 秒后仍未退出则 SIGKILL。 |

## 3. 限制与行为

- 每个任务是独立的进程组。超时、取消、会话关闭或过期、权限撤销、服务停止时，整组进程都会被终止；命令正常结束后，残留在该进程组里的后台子进程也会被清理（`nohup cmd &` 不能用来常驻）。
- 同一服务进程最多同时运行 4 个任务；输出（stdout+stderr 合并）只保留末尾 64K 字符；已结束的任务保留 1 小时（最多 200 个）。
- 任务归属于创建它的 MCP 会话；其他会话查询时一律返回 `JOB_NOT_FOUND`。
- 环境变量白名单：只传 `PATH HOME USER LOGNAME LANG LC_ALL LC_CTYPE TZ TMPDIR`，另设 `TERM=dumb`、`GIT_TERMINAL_PROMPT=0`、`DEBIAN_FRONTEND=noninteractive`、`LOCALBRIDGE_JOB=1`，并把当前 Node 的 bin 目录加入 PATH。**不传** `SSH_AUTH_SOCK`、`DISPLAY`、`XAUTHORITY`、`DBUS_SESSION_BUS_ADDRESS`、任何 `LOCALBRIDGE_*` 设置等。
- stdin 关闭：需要交互输入的命令（如 `sudo` 询问密码）会失败或挂起到超时。
- 审计只记录 `command.started` / `command.finished`、工作区 id、结果（如 `exit_0`、`timeout`、`revoked`）和耗时；**不记录命令文本和输出**。

## 4. 安全边界（重要）

- **2026-10-08 起使用 bubblewrap 沙箱**：整个文件系统只读，只有工作区根目录和私有 `/tmp` 可写；`~/.config/localbridge-linux`、`~/.local/state/localbridge-linux`、`~/.ssh`、`~/.gnupg` 被隐藏。仍共享内核与网络，**不是完整的安全边界**。npm 缓存等需要设置到工作区或 `/tmp` 内（例如 `npm_config_cache`）。文件工具的路径限制对 shell 无效。
- 故意用 `setsid` 等方式脱离进程组的恶意命令不保证能被终止。
- 只对可信的 Agent 使用；不需要时用 `set-shell WORKSPACE_ID off` 关闭（2026-10-08 起新建非公网工作区默认已开启）。
- 若需要更强隔离，应使用独立的低权限 Linux 用户或容器运行服务（后续可选项）。

## 5. 客户端注意

- 连接断开或会话过期后，旧会话的任务会被终止。重新连接后**不要盲目重跑**结果不明的命令，先检查工作区状态。
