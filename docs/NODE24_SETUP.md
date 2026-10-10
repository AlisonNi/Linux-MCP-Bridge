# RK3588 板上 Node.js 24 用户目录安装指引（用户手动执行）

 > 2026-09-27 用户已按本指引亲自在板上完成双重 SHA-256 校验、用户目录解压并报告 `linux arm64`、Node v24.21.0、npm 11.19.0；这是**Node 运行时验收记录，不是 Linux MCP 项目运行记录**。以下保留可重复安装步骤。仅在用户确认后，由用户在 RK3588 HDMI 图形桌面或 SSH 终端手动执行；无需 sudo，不改系统软件源，不编辑 `.bashrc`，不覆盖系统 Node。下载文件和新目录会写入用户家目录。总进度见 `PROJECT_PLAN.md`。

## 为什么选这个版本

用户已选 Linux arm64 Node 24 LTS 作为 MCP Bridge 的运行时，自己的项目仍主要是 C/C++、Python。官方 `https://nodejs.org/dist/index.json` 在 2026-09-27 返回当前 v24 LTS 为 **v24.21.0**（2026-09-07），列出 `linux-arm64` 包。官方 `https://nodejs.org/dist/v24.21.0/SHASUMS256.txt` 给出 `node-v24.21.0-linux-arm64.tar.xz` 的 SHA-256：

```
6ad1325edbdb5649c379b75a237147a666c95d4f9ae8d340fef2d1575d289ad2  node-v24.21.0-linux-arm64.tar.xz
```

Node 24 官方构建说明列出的 Linux arm64 兼容基础为 glibc >= 2.28、libstdc++ >= GLIBCXX_3.4.25；用户板子 glibc 2.31、GCC 9.4、内核 5.10、aarch64 满足基本版本条件，**用户已在该板上验证 Node 二进制可运行**。官方文档：https://github.com/nodejs/node/blob/v24.x/BUILDING.md 。

## 手动执行（先确认板上可访问 nodejs.org）

```bash
set -e
[ "$(uname -m)" = 'aarch64' ] || { echo '需要 aarch64 板子，停止安装' >&2; exit 1; }
command -v curl tar sha256sum xz
V=v24.21.0
FILE="node-$V-linux-arm64.tar.xz"
EXPECTED=6ad1325edbdb5649c379b75a237147a666c95d4f9ae8d340fef2d1575d289ad2
WORK="$HOME/Downloads/localbridge-node-$V"
DEST="$HOME/.local/opt"
mkdir -p "$WORK" "$DEST"
cd "$WORK"
curl --fail --location --proto '=https' --tlsv1.2 -o "$FILE" "https://nodejs.org/dist/$V/$FILE"
curl --fail --location --proto '=https' --tlsv1.2 -o SHASUMS256.txt "https://nodejs.org/dist/$V/SHASUMS256.txt"
printf '%s  %s\n' "$EXPECTED" "$FILE" | sha256sum -c -
awk -v f="$FILE" '$2 == f { print }' SHASUMS256.txt | sha256sum -c -
if [ -e "$DEST/node-$V-linux-arm64" ]; then echo '目标目录已存在，请先确认，不覆盖'; exit 1; fi
tar -xJf "$FILE" -C "$DEST"
export PATH="$DEST/node-$V-linux-arm64/bin:$PATH"
node -p 'process.platform + " " + process.arch'
node -v
npm -v
```

期望架构行是 `linux arm64`，版本为 `v24.21.0`；`npm -v` 为官方包内版本（无需在本文件固定）。如果 `uname -m` 不是 `aarch64`，脚本会立刻停止，不运行后续下载。若 `curl`/网络/校验/解压失败，`set -e` 会停止；请把错误贴给 AI 排查，**不要跳过校验，也不要为“解决”问题使用 sudo 或关闭 TLS 验证**。

`export PATH` 仅作用于**当前终端**；打开新终端后需重新执行：

```bash
export PATH="$HOME/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH"
node -v; npm -v
```

后续若要配置持久路径或 systemd 用户服务，先检查运行账户与配置授权，再单独确认；本指引不自动改任何 shell 启动文件。暂时不要在 Windows 源码目录、用户正式工作区或板上运行 `npm install`；待 Linux MCP 服务及锁文件准备好，再按验收步骤在新项目副本中安装其依赖。

## 请回传的只读核验结果

执行成功后回传：`node -p 'process.platform+" "+process.arch'`、`node -v`、`npm -v`、`ldd --version | head -1` 的输出。不要回传包含私密 MCP token 的配置文件或 URL。
