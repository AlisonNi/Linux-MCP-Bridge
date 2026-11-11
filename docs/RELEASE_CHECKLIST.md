# 发布检查清单（LocalBridge Linux）

本清单用于判断板上 LocalBridge 是否可以发布或重新开放公网。**公网重启（`scripts/lb restart --public 2`）必须在下列自动检查全部通过之后进行。**

## 一、自动检查（在板子上本机 shell 执行，不要通过 MCP 执行）

原因：`bridge-check` 需要读取本机配置中的令牌，而 MCP 沙箱会隐藏这些文件，所以只能在本机运行。

```bash
cd ~/mcp/LocalBridge-Linux-RK3588
scripts/lb status                       # 确认服务在运行（bridge-check local 需要）
scripts/release-check.sh                # npm test → npm run check → bridge-check local
scripts/release-check.sh --with-desktop gedit   # 另加 desktop-check（需要图形会话，且 gedit 已打开、工作区 desktop=on）
```

- `bridge-check local` 会**故意留下**一个运行中的命令和一个逃逸进程，用于验证紧急停止。
- 随后执行：`scripts/lb panic`，再执行 `node scripts/bridge-check.cjs after-panic`，确认所有命令已被终止。
- `desktop-check` 运行期间不要操作板子的鼠标和键盘。
- 脚本会把每一步的结果、关键文件的 sha256 写入本文件下方的“最近一次结果”，并在 `~/.local/state/localbridge-linux/release-checks/` 保存完整报告。令牌（64 位十六进制串）会被遮蔽。

## 二、人工确认

- [ ] 已阅读 `BEGINNER_GUIDE.md`（仓库根目录），重启后的恢复步骤可以照做。
- [ ] 新添加的工作区默认值符合预期（启用、可写、commands 开启、shell 关闭即沙箱、桌面关闭）。
- [x] 隐藏文件规则已由用户确认：允许 `.git`，其余保护名称不变（见指南第四节）。
- [ ] 沙箱模式没有 bubblewrap 时，`run_command` 拒绝执行，远端 allowUnsandboxed 不能绕过；宿主模式只能由本机 shell=true 选择。

## 三、公网

- 公网模式示例为 2 小时（`--public 2`）；可选范围 1–72 小时（默认 12），到时间自动停止。
- 公网重启会改变隧道地址，Arena 网页端必须移除旧连接并添加新地址。
- 公网启动后可选执行 `node scripts/bridge-check.cjs public`。

## 最近一次结果

<!-- AUTO-RESULT -->

```text
LocalBridge release check 20261008-155744
project: /home/cat/mcp/LocalBridge-Linux-RK3588
PASS  npm test
      ✔ missing executable is fatal (no retry loop); startup timeout retries (84.165193ms)
      ✔ without bwrap, run_command refuses and asks for confirmation (SANDBOX_UNAVAILABLE_CONFIRM_REQUIRED) (12.506025ms)
      ✔ without bwrap and with explicit allowUnsandboxed=true, the command runs and reports sandboxed=false (56.651181ms)
      ✔ with bwrap present, run reports sandboxed=true and allowUnsandboxed is not needed (61.834193ms)
      ℹ tests 69
      ℹ suites 0
      ℹ pass 69
      ℹ fail 0
      ℹ cancelled 0
      ℹ skipped 0
      ℹ todo 0
      ℹ duration_ms 12915.895894
PASS  npm run check
      
      > localbridge-linux-rk3588@0.5.2-dev check
      > node --check src/files.cjs && node --check src/search.cjs && node --check src/config.cjs && node --check src/public.cjs && node --check src/audit.cjs && node --check src/setup.cjs && node --check src/git.cjs && node --check src/jobs.cjs && node --check src/server.cjs && node --check src/tunnel.cjs && node --check src/bridge.cjs && node --check src/desktop.cjs && node --check scripts/bridge-check.cjs && node --check scripts/desktop-check.cjs && bash -n scripts/lb
      
SKIP  bridge-check local   (--skip-service)
SKIP  desktop-check        (add --with-desktop APP to run it)
sha256 of key files:
      6eba9853c8a8c037  src/audit.cjs
      1f81f5044a980fff  src/bridge.cjs
      cb3090c100fed198  src/config.cjs
      d35ed4bbdb3d36e9  src/desktop.cjs
      5d113fb27c40fcc8  src/files.cjs
      22fc2e86abe92a5b  src/git.cjs
      dbd325a6b1f6ec87  src/jobs.cjs
      1188e624e26c55c7  src/public.cjs
      303a002c3f3fda97  src/search.cjs
      8c2df845fccc38f5  src/server.cjs
      0a20c9383584326a  src/setup.cjs
      5c49c0c963b0635f  src/tunnel.cjs
      73d79ab2ad5ddbed  test/bridge.test.cjs
      5a629b2350ff05fe  test/desktop.test.cjs
      fdd37f580368e4f1  test/files.test.cjs
      9539d0b38e2a13ba  test/git.test.cjs
      c85f4e6cf02fe875  test/gitignore-regex.test.cjs
      2e44019001914add  test/hidden-files.test.cjs
      c41bde5aedd148fa  test/jobs.test.cjs
      a6c7e46b081d399d  test/public.test.cjs
      fc941e03d49995fb  test/sandbox.test.cjs
      660ce7014ac6aed7  test/search.test.cjs
      17fbe7887a1a5bd0  test/security.test.cjs
      6a648dc1a60cd8c0  test/server.test.cjs
      e027275cb78a9fca  test/setup.test.cjs
      fcdfd4ccc8ba33b9  test/shell-mcp.test.cjs
      eaf84194f566a986  test/tunnel.test.cjs
      f28a8ce2735e9a80  test/unsandboxed.test.cjs
      3c48ced3b95ed758  scripts/lb
RESULT: PASS
report: /home/cat/.local/state/localbridge-linux/release-checks/release-20261008-155744.txt
```
