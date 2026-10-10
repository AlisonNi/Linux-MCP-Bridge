# Windows → RK3588 手动 SCP 传输与板上验收前置清单

> **传输已执行；A 节命令为历史模板，请勿原样重复执行或覆盖现有目录。** 用户已选择自己通过 SCP 传输；AI 没有板上 SSH 连接或密码。此文档只涉及新项目 `LocalBridge-Linux-RK3588`，**不复制** Windows 原版的 `node_modules`、用户配置、邮件资料或含 MCP token 的 URL。用户已报告 `linux arm64` / Node v24.21.0 / npm 11.19.0 的板上运行结果；本项目已由用户手动传至 `/home/cat/soft/LocalBridge-Linux-RK3588`，SCP 退出码 0，`package-lock.json`/`src/server.cjs` 双端哈希匹配；**板上已安装依赖并通过 13/13 自动化测试和 check；用户随后报告专用 loopback 服务启动/healthz 通过，且用户报告本机 MCP 工具会话 PASS/DELETE 2xx/退出码 0，随后停机、6793 无监听；远程连接待验证**。板上项目根目录 `0707`，其他用户可写，用户表示可接受该权限风险；若存在不可信同机账号则不安全，仍建议只读清点并酌情收紧。用户已本人手动执行 C 节：`npm ci` 新增 126 包，板上 13/13 测试及 check 通过、总退出码 0；**随后已单独同意仅专用无机密配置与 loopback 服务，报告启动健康；未开放公网或真实工作区写入**。Windows 文档更新晚于 SCP，板上文档副本可能较旧。

## A. 从 Windows PowerShell 传输项目（用户手动执行）

使用你已经能 SSH 连接板子的 IP 地址替换 `REPLACE_WITH_BOARD_IP`；不必把 SSH 密码、私钥、MCP token 发给 AI。首次连接时请核实 SSH 主机指纹，别盲目接受陌生主机。

```powershell
$Project = 'D:\DevelopSoft\AIsoft\Arena_ShunCode\LocalBridge-Linux-RK3588'
Get-FileHash -Algorithm SHA256 (Join-Path $Project 'package-lock.json')
Get-FileHash -Algorithm SHA256 (Join-Path $Project 'src\server.cjs')
$BoardHost = 'cat@REPLACE_WITH_BOARD_IP'  # 请先改成板子实际 IP 或已验证的 SSH 主机名
if ($BoardHost -match 'REPLACE_WITH_BOARD_IP') { throw '仍是占位地址：先替换成板子的实际 IP 或 SSH 主机名' }
# 只读检查板上的目标路径是否不存在；若已存在请停下来核对版本，不覆盖。
ssh $BoardHost 'test ! -e /home/cat/soft/LocalBridge-Linux-RK3588'
if ($LASTEXITCODE -ne 0) { throw '目标目录已存在或 SSH 检查失败：先查明原因，不执行 SCP' }
Set-Location 'D:\DevelopSoft\AIsoft\Arena_ShunCode'
scp -r .\LocalBridge-Linux-RK3588 "${BoardHost}:/home/cat/soft/"
if ($LASTEXITCODE -ne 0) { throw 'SCP 失败：先检查板上目标目录和复制状态，不直接重试/覆盖' }
```

注意：PowerShell 中 `REPLACE_WITH_BOARD_IP` 是占位符，需替换成真实地址，**不要原样执行**；如果 `ssh ... test ! -e` 返回非零，可能是已有目录或连接故障，先检查原因，不直接强行覆盖。如果 Windows 没有 `scp` 命令，可用已信任的图形 SFTP 工具，仍只传这个新项目文件夹。**若自己修改 SCP 目标为 `/home/cat/soft`，须先确认它是已存在的目录；否则 `scp -r` 可能把新项目重命名为 `soft`，不能直接推断实际落点。**

## B. 在 RK3588 上核对传输是否完整（只读）

```bash
cd "$HOME/soft/LocalBridge-Linux-RK3588"
ls -la
sha256sum package-lock.json src/server.cjs
NODE_DIR="$HOME/.local/opt/node-v24.21.0-linux-arm64"
if [ -x "$NODE_DIR/bin/node" ]; then
  "$NODE_DIR/bin/node" -p 'process.platform + " " + process.arch'
  "$NODE_DIR/bin/node" -v
  PATH="$NODE_DIR/bin:$PATH" "$NODE_DIR/bin/npm" -v
else
  echo 'Node 24 尚不可执行，请先按 docs/NODE24_SETUP.md 完成安装'
fi
```

比较 `sha256sum` 与 Windows `Get-FileHash` 输出；大小写不同但十六进制哈希应一致。请仅回传哈希值和 Node 版本，不回传任何凭据。若板上 `npm` 的命令路径没有可执行位，可在该终端用 `export PATH="$NODE_DIR/bin:$PATH"; npm -v` 测试；**不要通过 sudo 解决环境问题**。

## C. 已完成：用户本人在板上安装依赖与运行测试（下列命令为历史记录，不要重复安装）

> 目前项目根目录 `0707`（其他用户可写）。用户表示可接受此风险；若同机有不可信账号，代码和依赖可能被篡改。用户重新设置 `$P` 后的权限清单显示多项 `0707` 目录与 `0664` 文件（回传末尾截断）；**以下 npm 安装/测试命令已由用户执行并回传通过**。

以下是已经执行过的命令记录：npm 公共仓库下载依赖并写入新项目的 `node_modules`；两个关键文件哈希和 Node 架构在执行前复核均通过。**不要为同步文档而重新执行**：

```bash
cd "$HOME/soft/LocalBridge-Linux-RK3588"
export PATH="$HOME/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH"
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check
```

完成上述无凭据的测试后，再单独讨论创建**专用无机密测试工作区**、运行 `node src/setup.cjs init /absolute/test/path`（写入用户私有配置和随机 token）、`npm start` 启动 loopback 服务、MCP HTTP 只读调用。不要把 `node src/setup.cjs show-url` 输出贴到公开聊天或仓库。公网访问和远程命令仍未实现，且需独立安全决策。
