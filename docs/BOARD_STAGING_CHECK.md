# RK3588 板上只读补查与隔离暂存哈希核对（用户手动执行）

> 状态：**指引，尚未执行**。所有 SSH、SCP、板上命令都由用户本人手动执行；助手不直连板子，也不通过 Windows MCP `run_command` 接板。本指引**不授权** `npm ci`、`npm test`、`chmod`、启动服务、安装 cloudflared 或开放公网。任何一步输出与预期不符：**立即停止**，只回传无机密的原始输出，不要删除、覆盖或重试。
>
> 旧副本 `/home/cat/soft/LocalBridge-Linux-RK3588` 全程**只读、不覆盖**。新版放入 `/home/cat` 下的私有暂存目录（`/home/cat` 为 755、属主 cat；不放在组可写的 `/home/cat/soft`）。

## 1. 板上只读补查（HDMI 终端或你自己的 SSH 会话）

```bash
P=/home/cat/soft/LocalBridge-Linux-RK3588
S=/home/cat/lb-stage-20260928
cd "$P" || echo 'STOP: 旧项目目录不可进入'
for f in src/public.cjs test/public.test.cjs docs/PUBLIC_TRIAL_OFFLINE.md; do
  if [ -L "$f" ]; then echo "SYMLINK $f -> $(readlink "$f")"
  elif [ -e "$f" ]; then echo "EXISTS $f"
  else echo "ABSENT $f"; fi
done
echo '--- 项目内符号链接（排除 node_modules，期望无输出）'
find "$P" -path "$P/node_modules" -prune -o -type l -print
echo '--- 锁/临时/编辑器残留（排除 node_modules，期望无输出）'
find "$P" -path "$P/node_modules" -prune -o \( -name '*.lock' -o -name '*.swp' -o -name '*.tmp' -o -name '.~*' -o -name '*~' \) -print
echo '--- 6793 监听与相关进程（期望无监听、无进程）'
ss -ltn 2>/dev/null | grep -E ':6793([^0-9]|$)' || echo '6793 NO LISTEN'
pgrep -af 'LocalBridge|src/server\.cjs|cloudflared' || echo 'NO RELATED PROCESS'
echo '--- 暂存路径（期望 STAGE ABSENT）'
if [ -e "$S" ] || [ -L "$S" ]; then ls -ld "$S"; echo 'STOP: 暂存路径已存在'; else echo 'STAGE ABSENT'; fi
ls -ld /home/cat "$P"
```

**期望**：三项均 `ABSENT`（不是 `SYMLINK`/`EXISTS`）；两个 find 无输出；`6793 NO LISTEN`；`NO RELATED PROCESS`（注意 `pgrep -af` 可能匹配到自身之外的无关进程，请原样回传判断）；`STAGE ABSENT`。

## 2. 创建私有暂存目录（板上唯一写入；仅在第 1 步全部符合后执行）

```bash
S=/home/cat/lb-stage-20260928
if [ -e "$S" ] || [ -L "$S" ]; then echo 'STOP: 已存在，不覆盖'; else (umask 077; mkdir "$S") && stat -c '%a %U:%G %F %n' "$S"; fi
```

**期望**：`700 cat:cat directory /home/cat/lb-stage-20260928`。

## 3. Windows PowerShell 传输到暂存目录（用户手动）

把 `REPLACE_WITH_BOARD_IP` 换成你的板子地址；不要把 SSH 密码、私钥或任何 MCP URL 发给助手。远端检查命令不含双引号，避免 Windows 原生命令参数引号被改写。

```powershell
$BoardHost = 'cat@REPLACE_WITH_BOARD_IP'
if ($BoardHost -match 'REPLACE_WITH_BOARD_IP') { throw '仍是占位地址：先替换' }
ssh $BoardHost 'S=/home/cat/lb-stage-20260928; test -d $S && test ! -L $S && test ! -e $S/LocalBridge-Linux-RK3588'
if ($LASTEXITCODE -ne 0) { throw '暂存目录不符合预期或目标已存在：停止，不传输' }
Set-Location 'D:\DevelopSoft\AIsoft\Arena_ShunCode'
scp -r .\LocalBridge-Linux-RK3588 "${BoardHost}:/home/cat/lb-stage-20260928/"
if ($LASTEXITCODE -ne 0) { throw 'SCP 失败：先检查暂存目录状态，不直接重试/覆盖' }
```

Windows 项目当前没有 `node_modules`，因此不会复制依赖；也不含配置、token 或审计文件。

## 4. 板上逐文件哈希核对（只读）

```bash
N=/home/cat/lb-stage-20260928/LocalBridge-Linux-RK3588
cd "$N" || echo 'STOP: 暂存副本不存在'
echo '--- 符号链接（期望无输出）'; find . -type l -print
echo '--- 文件数（期望 28）'; find . -type f | wc -l
sha256sum --quiet -c <<'EOF'
e1c7162df629ee1cf5e8cddda672e39f8e7f1200546c6509554ecee2d1727291  ARCHITECTURE.md
d2f5a1cb18314925ffe0a685d38d0d2dabe1ebc8801d83232e1a5233e70f9702  MCP_CAPABILITIES.md
5e808defe582199aec004f44401566a7dbd8e039c10d984b364af6f4317df123  README.md
32d4d21502e2a6941e4a0e1ef27c90228a7058ed8781c0205e1994284b431218  docs/BOARD_LOOPBACK.md
d325a74949de336ee365d1f25153823b8dedc2f0a6f5df9a5ca7e76659024b77  docs/BOARD_SCP.md
a792ef414df610823803f2c13300a411add96816177f6133907a1ae5a70b18a0  docs/NODE24_SETUP.md
b1936fb9f286d6afeeeb38fbdda17462a4b1fc641776e1539d600cf0db29dd1d  docs/PUBLIC_TRIAL_OFFLINE.md
9456b68f9f19f415b6038f9149a5d1cf207b21b578d33528c2750bf4493e8a5e  docs/REFERENCE_BRIDGES_REVIEW.md
74808bc122a40e9635ff6c2c07771f1c6e8a55b17c3c30dcd3ef297d8e25f345  docs/REMOTE_ACCESS_PLAN.md
cad23462bb421e16fa6457fe81c1a26f3211df2416e2e37e24259e29cfb157be  package-lock.json
46c6ae3d844fb0606c22141e9da4df0cbd21caedd1686a5e3243fa7e6deb428f  package.json
6eba9853c8a8c037748856ba8f5332cd1ed2df68d9e541180c61352199e6d447  src/audit.cjs
c7c1a5128fc5e4620be3e49543430dc084b3c2367d143e995143c658dd0eee45  src/config.cjs
ebdfc034c0807842da993d31bc87df106ab85d56d68b27cee186918dda82ad41  src/files.cjs
22fc2e86abe92a5bbe2e4c31a1479254148da86057d04a901a745c11da87ff78  src/git.cjs
1188e624e26c55c785c9c6644d39a857b3eef2491a9b7e7aece92b747d4b3029  src/public.cjs
19634951a34b209e0183dcf75256dedc54569aa534bc77b38fd972a568ab96c6  src/search.cjs
8e04722eb6fb1430858234d4995080e59f23382d86aa1721e5d68915b33796ab  src/server.cjs
b7484f23c5084413d4ff609510e8d5628dfba40a901d264bbfcc0c843fbb15b2  src/setup.cjs
ea8c1fdb30410672f3387baf8193dcc03f25380268a1d519fce08b019ad60ceb  test/files.test.cjs
9539d0b38e2a13ba7c4b060c89505964888b2863b4990a0ec156520ffc0ac566  test/git.test.cjs
498d24d11b1bed481c813c4c5a9e84ea0fabd46be12f6c1cb58aa9541f465a91  test/public.test.cjs
660ce7014ac6aed71fded9341a370704d23e0fcd084bcbd1506d75d0f2ca4eda  test/search.test.cjs
17fbe7887a1a5bd07b42e5fe0804ee2e298eac49a7c320ccc31acddc964e5b92  test/security.test.cjs
6a648dc1a60cd8c059adcd411991c21eecb4e6b3d66150b56c780e3da7a2c65b  test/server.test.cjs
19a3ab59126a49ccdb6b8b09469ea49dfec8bd1bed036c5947ebf06bf9865322  test/setup.test.cjs
EOF
echo "sha256sum_exit=$?"
sha256sum PROJECT_PLAN.md docs/BOARD_STAGING_CHECK.md
echo '--- 与旧副本差异概览（只读，排除 node_modules）'
diff -rq --exclude=node_modules /home/cat/soft/LocalBridge-Linux-RK3588 "$N"
```

**期望**：无符号链接；文件数 28（下表 26 个 + `PROJECT_PLAN.md` + 本文件）；`sha256sum --quiet` 不输出任何 FAILED 行，且 `sha256sum_exit=0`。`PROJECT_PLAN.md` 与本文件会随交接更新而变化，未列入固定清单，请把其 SHA 回传给助手，由助手与 Windows 当前版本对比。`diff -rq` 仅用于概览：预期在 `package.json`、`src/{config,setup,server}.cjs` 等文件显示不同，并出现 `Only in` 新文件行；旧副本中 `node_modules` 已排除。

## 5. 回传与停止条件

- 回传：第 1、2、4 步的原始终端输出（不含任何 token、URL、密码）；第 3 步只需说明 `$LASTEXITCODE`/是否报错。
- 任何 `SYMLINK`、`EXISTS`、意外进程、6793 监听、暂存路径已存在、SCP 非零、FAILED 或文件数不符：**停止**，不删除、不重试，等待与助手核对。
- 核对全部通过后，暂存副本上的 Node24 `npm ci --ignore-scripts --no-audit --no-fund`/`npm test`/`npm run check` **仍需用户另行明确同意**；权限收紧、公测配置、cloudflared、公网均为后续独立授权事项。
