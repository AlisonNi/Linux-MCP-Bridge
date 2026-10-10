# RK3588 本机 loopback MCP 验收（分步执行）

> 用户已明确同意本人手动创建无机密专用测试工作区、用户私有配置/随机 token，随后仅在板上 `127.0.0.1` 启动 Linux MCP 并验证只读/拒绝越界。**用户第一次预检退出码 2，未运行 mkdir/init；随后只读 stat 确认 W 为 `700 cat:cat`、hello/CFG/AUD 都为 `600 cat:cat`；用户通过交互式选项报告配置绑定及默认只读/shell 关闭均正确，随后报告仅 loopback 服务启动和健康检查成功（未提供原始日志）。用户随后通过交互式选项报告本机 MCP 工具烟测 PASS、会话 DELETE 2xx、退出码 0（无原始输出）；等待终端 A Ctrl+C 停机确认，不重跑 init、不输出 token/配置正文。** 板上 Node24/arm64 已 `npm ci` 成功（126 包）、自动测试 13/13、语法检查通过。不开放公网、通用命令、真实开发工作区写入。**不要发送 `show-url` 输出、配置原文或随机 token。**

项目路径 `/home/cat/soft/LocalBridge-Linux-RK3588`；源码目录 `0707`（可被其他用户写入）风险由用户接受，但若板上有不可信本机账号不能当作安全隔离。本文件在 SCP 之后写入 Windows 项目，板上副本未同步，**不要为更新文档而盲目覆盖项目**。

## 第一步：仅创建测试工作区、私有配置/审计（用户手动）

以下是首次创建用的历史命令，**目前预设路径已存在，不要再次执行或覆盖**；先核查配置内的工作区绑定及默认权限：

```bash
(
  set -e
  P="$HOME/soft/LocalBridge-Linux-RK3588"
  W="$HOME/lb-mcp-smoke-20260927"
  CFG="$HOME/.config/localbridge-linux/rk3588-smoke.json"
  AUD="$HOME/.local/state/localbridge-linux/rk3588-smoke-audit.jsonl"
  NODE_DIR="$HOME/.local/opt/node-v24.21.0-linux-arm64"
  if [ -e "$W" ] || [ -e "$CFG" ] || [ -e "$AUD" ]; then
    printf '测试工作区、配置或审计文件已有同名路径；先检查，不覆盖。\n'
    exit 2
  fi
  test -f "$P/src/setup.cjs"
  test -x "$NODE_DIR/bin/node"
  umask 077
  mkdir -m 700 "$W"
  printf 'print("bridge smoke")\n' > "$W/hello.py"
  cd "$P"
  export PATH="$NODE_DIR/bin:$PATH"
  export LOCALBRIDGE_CONFIG_PATH="$CFG"
  export LOCALBRIDGE_AUDIT_PATH="$AUD"
  node src/setup.cjs init "$W" 'RK3588 smoke'
  stat -c '%a %U:%G %n' "$W" "$CFG" "$AUD"
)
rc=$?
printf '准备步骤退出码: %s\n' "$rc"
```

`init` 默认设置只读（2026-09-27 当时 shell 关闭；2026-10-08 起非公网新建工作区 shell 默认开启，见 docs/COMMANDS.md），owner-only 配置/审计目录在工作区外，**不打印 token**；如退出码非 0，须先检查落地状态，不盲目重做。已有配置只读校验经用户报告通过；双终端启动与健康检查见第二步，MCP 工具会话待第二步结果。**本阶段尚未授权公网或真实项目写入。**

## 第二步：仅 loopback 启动和无凭据健康检查（用户报告成功；以下是历史命令，勿再次启动）

用户通过交互式选项报告既有配置只读核验全部符合、退出码 0；随后报告终端 A 启动成功、终端 B healthz/ss 显示仅 `127.0.0.1` 监听（未提供原始输出）。**不要重跑 init 或第二次 npm start**。

终端 A（保持打开；只绑定 `127.0.0.1`，不打印 token）：

```bash
cd "$HOME/soft/LocalBridge-Linux-RK3588" || exit 1
export PATH="$HOME/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH"
export LOCALBRIDGE_CONFIG_PATH="$HOME/.config/localbridge-linux/rk3588-smoke.json"
export LOCALBRIDGE_AUDIT_PATH="$HOME/.local/state/localbridge-linux/rk3588-smoke-audit.jsonl"
export LOCALBRIDGE_PORT=6793
npm start
```

在另一个板上终端 B，健康检查不需要 bearer URL：

```bash
"$HOME/.local/opt/node-v24.21.0-linux-arm64/bin/node" -e "fetch('http://127.0.0.1:6793/healthz').then(async r => {const j = await r.json(); console.log('HTTP',r.status,'service',j.service,'status',j.status); if(r.status!==200 || j.service!=='LocalBridge-Linux') process.exitCode=1}).catch(e=>{console.error('healthz failed:',e.message);process.exitCode=1})"
ss -ltn '( sport = :6793 )'
```

预期 A 显示 `LocalBridge Linux development MCP listening on 127.0.0.1:6793`；B 显示 `HTTP 200 service LocalBridge-Linux status development`，`ss` 列出 `127.0.0.1:6793`。若 `ss` 未安装则只报告工具缺失，不据此判服务失败。**端口占用/启动失败先检查现状，不杀其他进程、不盲目改端口重试。**成功后再进行不打印 token 的本机 MCP initialize/tools/list/只读及拒绝越权验证；完成后 A 终端 Ctrl+C 停止服务。不要把 show-url/token/私有配置贴进对话。

## 第三步：本机 MCP 工具只读烟测（用户报告通过；下列命令为历史记录，勿重复执行）

用户已在板上终端 B 报告以下整块烟测通过；命令保留为记录，不要重复执行（只在内存读取 CFG 的 token，不打印 URL/token；请求拒绝写入但文件必须保持不变；finally 尝试 DELETE 会话）。如果失败，先根据退出码及不含凭据的错误核查状态，不要重复初始化或执行写入。

```bash
(
  set -e
  cd "$HOME/soft/LocalBridge-Linux-RK3588"
  export PATH="$HOME/.local/opt/node-v24.21.0-linux-arm64/bin:$PATH"
  export LOCALBRIDGE_CONFIG_PATH="$HOME/.config/localbridge-linux/rk3588-smoke.json"
  node <<'NODE'
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { loadConfig } = require('./src/config.cjs');

(async () => {
  const workspaces = await loadConfig();
  assert.equal(workspaces.length, 1);
  const w = workspaces[0];
  assert.equal(w.enabled, true);
  assert.equal(w.write, false);
  assert.equal(w.shell, false);
  const url = 'http://127.0.0.1:6793/mcp/' + w.token;
  const baseHeaders = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  let sid = null, nextId = 0;
  async function rpc(method, params = {}) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { ...baseHeaders, ...(sid ? { 'Mcp-Session-Id': sid } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++nextId, method, params })
    });
    if (method === 'initialize' && r.ok) sid = r.headers.get('mcp-session-id');
    assert.equal(r.status, 200, `${method} HTTP ${r.status}`);
    const message = await r.json();
    assert.ok(!message.error, `${method} returned JSON-RPC error`);
    return message.result;
  }
  const call = (name, args = {}) => rpc('tools/call', { name, arguments: args });
  const payload = result => JSON.parse(result.content[0].text);
  try {
    await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'rk3588-manual-smoke', version: '1' } });
    assert.ok(sid, 'missing session id');
    const list = await rpc('tools/list');
    const names = list.tools.map(x => x.name);
    assert.equal(names.length, 10);
    assert.ok(!names.includes('run_command'));
    const info = payload(await call('workspace_info'));
    assert.equal(info.write, false);
    assert.equal(info.shell, false);
    const files = payload(await call('list_directory', { path: '.' }));
    assert.ok(JSON.stringify(files).includes('hello.py'));
    const found = payload(await call('find_files', { patterns: ['**/*.py'] }));
    assert.ok(found.files.includes('hello.py'));
    const matches = payload(await call('search_files', { pattern: 'bridge smoke' }));
    assert.ok(JSON.stringify(matches).includes('hello.py'));
    const read = payload(await call('read_file', { path: 'hello.py', startLine: 1, endLine: 1 }));
    assert.ok(JSON.stringify(read).includes('bridge smoke'));
    const denied = await call('write_file', { path: 'hello.py', content: 'changed\n', expectedVersion: read.version });
    assert.equal(denied.isError, true);
    assert.match(denied.content[0].text, /PERMISSION_DENIED/);
    const outside = await call('read_file', { path: '../outside.txt' });
    assert.equal(outside.isError, true);
    assert.match(outside.content[0].text, /PATH_DENIED/);
    assert.equal(await fs.readFile(w.root + '/hello.py', 'utf8'), 'print("bridge smoke")\n');
    console.log('PASS: initialize; tools=10, no run_command; list/find/search/read; write/traversal denied; hello.py unchanged');
  } finally {
    if (sid) {
      try {
        const r = await fetch(url, { method: 'DELETE', headers: { Accept: baseHeaders.Accept, 'Mcp-Session-Id': sid } });
        console.log('Session DELETE HTTP', r.status);
        if (!r.ok) process.exitCode = 1;
      } catch (e) {
        console.error('Session cleanup failed:', e.message);
        process.exitCode = 1;
      }
    }
  }
})().catch(e => { console.error('SMOKE FAIL:', e.message); process.exitCode = 1; });
NODE
)
rc=$?
printf 'MCP 烟测退出码: %s\n' "$rc"
```

预期 PASS，`Session DELETE HTTP` 为 2xx，退出码 0。不要将真实 bearer URL 或配置原文回传。烟测结束后到**终端 A**按 Ctrl+C 停止 `npm start`；若 smoke 测试失败也应先收集无凭据的错误及 `hello.py` 只读状态，再停服务/排查，**不盲目重复有副作用请求**。这仍不是远程 Windows→RK3588 连接、Git 工作区或写权限验收；公网/通用 shell 未授权。

## 第四步：关闭本次临时服务（用户报告已完成；下列检查命令为历史记录）

用户通过交互式选项报告在板上终端 A 按 Ctrl+C 并确认 6793 无监听/healthz 不可达（无原始输出）。不要再次为核对而启动服务或 `killall node`。当时终端 B 的只读检查命令：

```bash
ss -ltn '( sport = :6793 )'
"$HOME/.local/opt/node-v24.21.0-linux-arm64/bin/node" -e "fetch('http://127.0.0.1:6793/healthz',{signal:AbortSignal.timeout(3000)}).then(r=>{console.log('仍可访问 HTTP',r.status);process.exitCode=1}).catch(()=>{console.log('本机 healthz 不可达（需结合 ss 确认端口已关闭）')})"
```

预期 `ss` 只有表头、没有 `6793` 的 LISTEN，healthz 不可达。若仍有监听，先检查当前终端/进程，不杀未知进程、不重复 start。留存用户私有配置与审计文件供后续安全验收；不要粘贴其中 token，也不自动删除。公网/真实工作区写入仍需独立批准。
