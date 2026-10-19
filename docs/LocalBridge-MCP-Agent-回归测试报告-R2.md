# LocalBridge MCP — 新版本回归测试报告 R2

> **结论：上轮 3 项问题在本轮复测范围内均已解决，核心开发流程未见退化；新发现 2 项可复现缺陷：UTF-8 BOM 保真问题（P1）和 Git 文件筛选误用通配语义（P2）。**
>
> 本轮重新发现并实际调用全部 **16 个工具**，完成 **200 次 tools/call、37 个远端命令作业、20 次 MCP 初始化**。新问题的上版行为未测试，不能据此认定为本次修改引入的回归。

## 1. 测试基线、环境与安全边界

### 1.1 与上轮保持可比

已回顾上轮报告、完整工具定义、调用证据及测试脚本。本轮优先原样复测：

- **LB-001 / P1：** `dryrun:true` 拼写错误、`read_file.unexpectedField:true` 被静默接受。
- **LB-002 / P2：** `startLine=0` 仅返回文本、反向行范围和 `FILE_BUSY` 缺少针对性恢复指引。
- **LB-003 / P2：** `cancel_command` 幂等性文字与 annotation 矛盾。

复用了上轮 Python、Git、错误恢复和任务会话测试脚本；测试根路径更换为本轮唯一目录，核心样本和参数保留。另对嵌套参数、新增输出字段、编码和特殊文件名开展探索。

### 1.2 环境

| 项目 | 上轮 R1 | 本轮 R2 |
|---|---|---|
| 测试平台 | Arena.ai Agent Mode | 相同 |
| 服务版本字符串 | `localbridge-linux / 0.5.2-dev` | **仍为 `0.5.2-dev`** |
| agentExperienceVersion | 3 | **4** |
| runtimeInstanceId | `e71e7645-0408-4aef-a2db-af08c59377c9` | `8aec81ad-bc95-4bf3-b564-49acf5301ba4` |
| 源码提交/构建号 | 未取得 | 未取得，不能仅凭版本字符串确定代码版本 |
| 当前端点 | 上轮端点 | `https://battle-approve-kentucky-motorcycles.trycloudflare.com/mcp/<REDACTED>` |
| MCP 协议 | `2025-03-26` | 相同，实际响应为 JSON |
| 原生平台连接器 | `unsupported` | 重新检查仍为 `unsupported`，属于平台接入限制 |
| 实际调用方式 | Python HTTP 客户端直接调用远端 MCP | 相同；不是用 Arena 本地文件工具模拟远端结果 |
| 远端环境 | Linux aarch64、Python 3.8.10、Git 2.25.1 | 重新执行验证：Linux `5.10.160 aarch64`、Python `3.8.10`、Git `2.25.1` |
| 工作区 | `/home/cat/Projs/yolo` | 相同 |
| 模式 | commands/write/git 开启、sandbox、非交互 | 相同；新增 `commandsEnabled:true`、`hostShellAllowed:false` |
| 本轮时间 | — | **2026-10-15 09:07:37–09:14:16，Asia/Shanghai** |

测试窗口内 20 次初始化成功，20 次会话 DELETE 返回 HTTP 200；未观察到传输错误。直接客户端无自动重试，未在未知结果后盲目重复写入。

### 1.3 `/tmp` 限制及重新授权

本轮没有自动沿用上轮授权。发现当前文件工具仍只能使用工作区相对路径，而沙箱 `/tmp` 仍为每条命令独立后，先向用户询问。用户本轮明确选择：**授权在 `.localbridge-tasks` 下创建独立测试子目录**。

实际目录：

```text
/home/cat/Projs/yolo/.localbridge-tasks/qa-r2-ace178daba
```

所有测试文件、代码和两个临时 Git 仓库均位于该目录；另有一条命令用私有 `/tmp` 验证隔离。本轮没有修改 MCP 源码、原业务项目文件、全局 Git 配置或系统配置，没有读取敏感凭据、执行远端网络命令或安装依赖。

**清理已完成：** 校验目录名、非符号链接和归属标记后，仅删除本轮子目录；回查 ENOENT，最终作业列表无 running job。共享 `.localbridge-tasks` 父目录及作业历史未删除，因不能把共享资源认定为本轮独占。

## 2. 重新发现的能力及变化

### 2.1 当前工具清单

本轮来自真实 `tools/list`，与上轮名称数量相同；以下全部已实际调用。调用数包括故意失败输入。

| 工具 | 调用数 | 本轮覆盖 |
|---|---:|---|
| `connection_info` | 4 | 身份、权限、运行时连续性、未知字段拒绝 |
| `workspace_info` | 2 | 工作区、新 scratch 指引、未知字段拒绝 |
| `list_directory` | 7 | 分页、重复读取、失败副作用及清理确认 |
| `find_files` | 2 | glob、结果上限、深度上限 |
| `search_files` | 4 | 字面搜索、上下文、gitignore 开关、非法正则 |
| `read_file` | 57 | 内容/版本/分页、错误、BOM、并发一致性 |
| `write_file` | 35 | 创建/替换、父目录、未知字段、并发 CAS |
| `apply_patch` | 17 | dryRun、严格参数、冲突、旧 SHA、BOM/no-op |
| `git_status` | 5 | 未跟踪、修改、提交后干净、diffEmpty 对照 |
| `git_diff` | 9 | 工作树/暂存/删除、特殊文件名、diffEmpty |
| `list_skills` | 2 | 发现 skill、无参工具未知字段拒绝 |
| `get_skill` | 1 | 读取已发现的 `rk3588-safe-edit` |
| `run_command` | 39 | Python/Git、错误退出、超时、系统信息、独立字节校验 |
| `get_command_output` | 6 | 取消后状态、跨会话恢复、输出视图/缓冲截断 |
| `cancel_command` | 2 | 同一已知作业重复取消 |
| `list_commands` | 7 | 恢复、截断元数据、无活动任务检查、未知字段拒绝 |

合计 199 次已发现工具调用，另有 1 次故意调用 `qa_nonexistent_tool`。39 次 `run_command` 中 2 次在参数阶段被拒绝，实际创建 37 个作业。

### 2.2 实际观察到的改进

- 输入严格性说明已加入 initialize instructions；无参工具也公开 `additionalProperties:false`。
- 校验错误变为 `structuredContent.error`，包含 `code/details/recovery/retryable/actionMayHaveCompleted`。
- `cancel_command.annotations.idempotentHint` 已改为 `true`。
- `commandsEnabled` / `hostShellAllowed` 让命令能力与宿主执行权限更清楚。
- `persistentScratchPath=.localbridge-tasks`、`scratchPathAllocated=false` 与说明明确区分建议路径和已分配目录。
- `git_diff.diffEmpty` 明确表示所选 diff 为空，不等同整个仓库干净。
- 输出新增 `outputIncluded`、`truncationScope`、`*BufferTruncated`，区分“本次少返回”和“缓冲区已丢失中间输出”。
- `read_file.endLine` 描述明确说明空范围可为 `startLine-1`；上轮观察项已有文档澄清。

没有新增专用文件移动/删除、Git 写操作、交互终端或桌面工具。Git init/add/commit 仍通过授权的 Bash 完成，不将其误称为专用 Git MCP 工具。

## 3. 上轮问题复测结果

| 问题 | 同输入复测及额外验证 | 实际结果 | 本轮判定 |
|---|---|---|---|
| **LB-001 / P1** 未知字段被忽略 | 同样的 `dryrun:true`、`unexpectedField:true`；读回内容/SHA；正确 dryRun 和实际补丁对照；额外测试嵌套 hunk、命令 typo、带 createParents 的非法写入 | 全部非法字段返回 INVALID_ARGUMENT；错拼 dryrun 后 `before\n` 和 SHA 不变；正确 dryRun 不落盘，正常补丁可用；未产生错误命令标记或父目录 | **已解决（已测范围）** |
| **LB-002 / P2** 错误格式和恢复信息 | 相同 `startLine=0`、`startLine=3,endLine=2`；3 轮并发双写实际触发 FILE_BUSY | 参数错误有结构化字段路径/expected；范围错误明确约束；FILE_BUSY 给出 100–500 ms 等待、协调、重读和不盲重放建议，retryable=true | **已解决（已测路径）** |
| **LB-003 / P2** 幂等性元数据矛盾 | 重新读工具 schema；启动本轮作业、取消、查询、再取消 | hint=true；第一次 stopping，最终 killed/cancelled；第二次 cancelRequested=false、仍 killed | **已解决** |

### 关键证据

报告的 **E#### 是本轮 `evidence.jsonl` 的行号**，不要与上轮同名行号混用。

**LB-001，E0016–E0017：**

```json
{
  "code": "INVALID_ARGUMENT",
  "message": "INVALID_ARGUMENT: unknown field dryrun; check tools/list",
  "retryable": false,
  "actionMayHaveCompleted": false,
  "details": {
    "issues": [{"code":"unknown_field","path":["dryrun"],"expected":"a field declared in tools/list","receivedType":"unknown field"}],
    "allowedFields": ["path","expectedVersion","hunks","dryRun"]
  }
}
```

回读仍是 `before\n`，版本仍为 `sha256:9160d4be34c8695bd172a76c7c7966587ea5a4d991ad22c87b2b91af54aa9ebb`。

**LB-002，E0019–E0020、E0168：**

- `startLine=0` → `INVALID_ARGUMENT`，issue.path=`["startLine"]`，expected=`minimum 1`。
- 反向范围 → `INVALID_READ_RANGE: ... endLine must be >= startLine ...`。
- 并发忙 → `Another writer is editing this file. Wait briefly (100-500 ms), coordinate writers, then read the latest version and reconcile ... do not replay the old payload blindly.`

**LB-003，E0105–E0107 与 tools.json：** 元数据和实际重复取消行为一致。

本轮全部 39 次 `isError` 工具响应均有结构化 error。非法正则仍有较通用的 recovery，但 message 已指出表达式错误；不据此把已解决的 LB-002 再次列为同一未修缺陷，也不宣称所有可能错误分支均验证。

## 4. 核心功能回归与新增能力验证

负向测试按“应拒绝且无副作用”验收；命令非零退出不等于 MCP 调用异常。

| 用例／场景 | 工具与实际操作 | 预期 | 实际结果 | 状态 |
|---|---|---|---|---|
| CON-01/02 | initialize、tools/list、全部工具调用 | 真实远端可用，不依赖旧列表 | 16/16 调用，20 次初始化成功 | 通过 |
| A 项目探索 | write_file 建 README/PLAN/代码；list/find/search/read | 能说明自建项目与运行方法 | 无依赖均值计算项目，unittest 运行；路径为远端 scratch 子目录 | 通过 |
| 目录与搜索 | 两页目录、结果/深度上限、gitignore 默认与关闭 | 页面正确，截断诚实标注 | RESULT_LIMIT/DEPTH_LIMIT；忽略开关匹配预期；末尾两次完整目录均为相同 24 项 | 通过 |
| 文件基础 | 中文空格路径、read_file 行/字节分页、版本核对 | 不拆 UTF-8 字符；全文件 SHA 一致 | 小于单行限制时报 LINE_LIMIT；10 字节读取完整中文首行；独立 SHA 对照一致 | 通过 |
| B 代码闭环 | 同上轮 mean 整除错误 → 4 单测 → dryRun/patch → 再测/py_compile | 先暴露 2 错误，后全部通过 | 4 项/2 失败、exit=1 → 4 项通过、exit=0；最终复验通过 | 通过 |
| 安全修改 | 旧 SHA、expectedVersion=new 覆盖旧文件 | 拒绝且不改变已修内容 | STALE_FILE；回读正常 | 通过 |
| 补丁原子性 | 第二 hunk 不匹配、重复锚点、嵌套非法字段 | 无部分修改 | PATCH_CONFLICT/INVALID_ARGUMENT；完整 fixture 不变 | 通过 |
| CRLF | 普通 CRLF 文件改一行后检查原始字节 | 保留换行 | 与上轮相同字节断言通过；**不代表带 BOM 情况通过** | 通过 |
| C Git 工作流 | Bash init/add/commit；git_status/git_diff | 正确反映未跟踪、修改、暂存、删除 | 普通文件和 Unicode 内容差异正确 | 通过 |
| 新 diffEmpty | 只剩 untracked 文件时比较 status/diff | 仓库脏但所选 diff 可为空 | status.clean=false；diffEmpty=true，legacy clean=true，符合新文档 | 通过 |
| D 错误恢复 | 缺失文件/父目录、createParents 恢复、错误范围、未知工具/jobId | 清楚拒绝，可继续操作 | 结构化错误；创建父目录后回读成功；后续任务正常 | 通过 |
| 严格参数扩展 | null、字符串行号、小数、未知 hunk 字段、缺 newText | 在执行前拒绝 | INVALID_ARGUMENT，字段定位正确 | 通过 |
| 非法调用无副作用 | run_command.waitms typo；非法 write+createParents | 不运行、不创建路径 | 输出标记及 unknown-parent 均 ENOENT | 通过 |
| Shell | stdout/stderr、exit 7、cd/export 分离 | 正确报告非零退出；状态不持久 | 两流和 exitCode=7 正确；后条变量 unset、cwd 使用指定值 | 通过 |
| 超时/取消 | 1 秒 timeout、主动取消及重复取消 | 终止并报告原因 | timeout/cancelled，success=false；无成功尾标记 | 通过 |
| 子进程寿命 | 超时任务产生 3 秒后写标记的子进程；再等 4 秒检查 | 子进程不能继续写 | 没有延迟标记，检查 exit=0 | 通过（有限样本） |
| E 跨会话 | running job → DELETE 会话 → initialize → list/poll 同 jobId | 不重复执行也能恢复 | 同一 jobId 完成，runtimeInstanceId 一致 | 通过 |
| 并发 CAS/读取 | 3 轮双会话同 SHA 写入；3 路读同文件 | 每轮仅一方成功；读一致 | 2 轮 STALE_FILE、1 轮 FILE_BUSY；3 路读取一致 | 通过（有限样本） |
| 输出视图/缓冲 | 11 字符输出取尾 3 头 2；tailChars=0；70 KB 输出 | 区分响应裁剪与缓冲丢失 | 小输出 response truncated=true、buffer=false；大输出 buffer=true；list scope=retained-buffer | 通过 |
| scratch/权限说明 | 新 scratch 建独立子目录；跨命令工作区/私有 tmp 对照 | scratch 可持续；tmp 不共享 | 文件跨工具/命令可见；tmp 样本不保留 | 通过 |
| 沙箱策略 | allowUnsandboxed=true 的无害 printf | 不受远端参数降级 | 仍 executionMode=sandbox，ignoredFields 明示忽略 | 通过 |
| Skills | list_skills → get_skill | 指导文件能读取，不当作工具调用 | 读取 rk3588-safe-edit，未执行其他业务代码 | 通过 |
| BOM 探索 | 带 BOM 的 CRLF/LF 文件，小补丁与 no-op，对照原始字节 | 非锚点字节保留，元数据真实 | 两次真实修改丢 BOM；no-op 未写盘但提议字节/版本错误 | **失败：LB-004** |
| Git 特殊文件名 | 字面 `literal*.txt` 与邻居 `literalX.txt` | file 只筛选指定真实文件 | 返回邻居差异；未暂存/暂存均复现 | **失败：LB-005** |
| 清理 | 归属校验→删除唯一子目录→复查 | 不碰共享目录或其他文件 | 清理 exit=0；目标 ENOENT；无运行作业 | 通过 |

### 自动审计与覆盖范围

- 200 次工具调用：161 次非 `isError`，39 次 `isError`。后者主要是预设非法输入和冲突，不是 39 个缺陷。
- 161 次非错误响应均通过当前公开 outputSchema 校验，JSON 文本与 structuredContent 一致。**这不能证明语义正确**，BOM 和 Git 筛选问题正是结构合法但结果错误的例子。
- 上轮固定 31 个断言，本轮 **29 通过、2 未测试、0 失败**；上轮失败的 4 个断言本轮全部通过。
- 2 个未测旧断言是“内部符号链接拒绝”和“从子目录搜索继承祖先 gitignore”。本轮未选这两项复测，不能以空样本默认算通过。
- 扩展断言 13 项：9 通过、4 失败，4 个失败归并为 **2 个新问题**。
- 总计 44 个离线断言：**38 通过、4 失败、2 未测试**。断言不是全部人工场景，也不是产品功能通过率。
- 审计脚本沿用旧 ID，但修正了“把越 EOF 的空页面当完整文件”这一判据范围，并对无调用样本明确标未测；该本地判据调整不是服务缺陷或服务修复。

## 5. 新发现的问题——可直接交给 Codex

严重度沿用上轮：P1 影响自主操作正确性/文件保真，应优先修；P2 为受限功能或接口问题。没有发现 P0。本节均是实测，根因推测没有源码验证。

### LB-004 · P1：文本解码隐藏 UTF-8 BOM，实际补丁删除非目标字节；no-op 提议元数据也不真实

**状态：已复现。** 两种行尾、两种 fixture 创建方式均有证据。属于本轮首次发现，不确定上版是否已存在。

**涉及工具：** `write_file`、`read_file`、`apply_patch`；用 `run_command` 中 Python 的 `Path.read_bytes()` 独立核对。

#### 复现 A：修改第二行，首部 BOM 意外消失

1. 在独立目录通过 `write_file(expectedVersion="new")` 创建：

```json
{"content":"\ufefffirst\r\nsecond\r\n"}
```

2. `read_file` 获取最新 SHA。返回 `bytes=18`，但 content 是 `first\r\nsecond\r\n`，已没有开头 U+FEFF。
3. `apply_patch` 使用最新 SHA，仅替换 `second` → `SECOND`。
4. 远端按原始字节读取。

**预期：** `b'\xef\xbb\xbffirst\r\nSECOND\r\n'`，仍 18 字节。

**实际：** `b'first\r\nSECOND\r\n'`，15 字节；补丁返回成功、`bytesBefore=18,bytesAfter=15`，独立保真断言 exitCode=1。

证据：**E0180–E0183**。

#### 复现 B：独立创建 LF 样本，避免归因于 write_file 或 CRLF

使用远端 Python 写入：

```python
Path('bom-noop.txt').write_bytes(b'\xef\xbb\xbfalpha\nunchanged\n')
```

原始 19 字节，SHA-256：

```text
83287d85f7db0e8886600ec36fe74a6dc582fe4df670e35f1d2a313fd431d3a3
```

`read_file` 后，先做 `unchanged` → `unchanged` 的 no-op：

- dryRun 提议 `bytesAfter=16`，proposedVersion=`sha256:f5fd4d684b619a58a06b6d8174355244f6cd2d06aab2319131dc4e35279ccd69`。
- 正式 no-op 返回 `unchanged:true`，但同样提议 16 字节和该不同 SHA。
- **独立回读证明实际文件仍为 19 字节、BOM 仍在，原 SHA 未变。** 所以不能声称 no-op 删除了 BOM；这里的问题是提议元数据与真实未变文件不一致。

随后再使用最新 SHA，仅替换 `alpha` → `ALPHA`：

```json
{"bytes":16,"hex":"414c5048410a756e6368616e6765640a","bom_present":false}
```

保真断言再次 exitCode=1。

证据：**E0206–E0211、E0251–E0253**。普通无 BOM 文件的 no-op 对照版本不变，见 E0212–E0214。

#### 影响、可能原因与建议

- 用户只要求修改锚点文本，但文件首部的编码标记被隐式删除；可能影响依赖 BOM 识别编码的工具，并产生未经请求的字节变化。未演示具体下游程序故障，不作扩大推断。
- read_file 隐藏 BOM，使 Agent 无法仅根据 content 保真重建原文件。SHA 虽覆盖原始文件，仍不能防止正确版本上的意外转换。
- **可能原因：** UTF-8 解码默认吞掉 BOM，补丁再编码时未恢复；no-op 判断比较解码文本，提议 SHA 却对无 BOM 字节计算。仅是黑盒推断。
- **建议：** 统一读/补丁的 BOM 策略，保留原始 BOM，或显式暴露并默认保持编码元数据；proposedVersion、bytesAfter 与实际将写出的字节同源计算。对 no-op 返回原版本和原字节数，不报告一个不会落盘的版本。

**Codex 验收用例：**

1. UTF-8 BOM + LF、CRLF 均覆盖，分别由文件工具和独立 Python 建样本。
2. read_file 不无声丢失完整文本的 BOM 信息。
3. 只改中间锚点，首部 `EF BB BF` 和行尾逐字节保留；将全文件实际字节与明确预期比较。
4. dryRun 不改盘；正式 patch 的 SHA/bytes 与 `read_bytes()` 一致。
5. no-op 的实际文件、版本、字节数均不变；提议值与之相同。
6. 上轮正常 UTF-8/CRLF、STALE_FILE 和冲突原子性回归仍通过。

### LB-005 · P2：git_diff.file 使用 Git pathspec 通配语义，指定一个文件却返回其他文件差异

**状态：已复现三次，包括未暂存和暂存区；有原生 Git 字面路径对照。** 上轮仅覆盖普通文件名，不能判定由本次修改引入。

**涉及工具：** `git_diff`，通过 `write_file` 与 `run_command` 创建本轮临时仓库样本。

工具描述将 `file` 定义为“相对所选目录的可选路径”，没有声明 glob/pathspec 表达式。Linux 允许真实文件名中包含 `*`。

#### 最小复现

1. 在独立临时仓库创建并提交两个不同文件：

```text
literal*.txt
literalX.txt
```

2. 仅修改 `literalX.txt`，保持 `literal*.txt` 完全不变。
3. 调用：

```json
{
  "name":"git_diff",
  "arguments":{"path":"<TEST_DIR>/special-repo","file":"literal*.txt"}
}
```

**预期：** 指定文件无差异，`diff=""`、`diffEmpty=true`。

**实际：** 返回成功，但 `file` 回显 `literal*.txt`，diff 内容却是：

```diff
diff --git a/literalX.txt b/literalX.txt
--- a/literalX.txt
+++ b/literalX.txt
@@ -1,2 +1,3 @@
 base
 change literalX.txt
+ONLY-NEIGHBOR-CHANGED
```

且 `diffEmpty=false,clean=false`。

4. 在同一远端仓库对照：

```bash
git --literal-pathspecs diff --exit-code -- 'literal*.txt'
```

返回 **exitCode=0，输出为空**。

5. 暂存 `literalX.txt`，对相同 file 调用 `git_diff(staged=true)`：再次返回邻居文件的差异；`git --literal-pathspecs diff --cached --exit-code -- 'literal*.txt'` 仍为空、exit=0。

证据：两文件都变化时的首次异常 **E0195/E0197**；更强的“目标干净、邻居变化”对照 **E0217–E0221**。

#### 影响、可能原因与建议

- 这是只读筛选错误，不是直接文件破坏。Agent 可能把其他文件的修改归因给目标文件，做出错误的变更审查或后续修改判断。
- **可能原因：** 用 `git diff -- <file>` 传路径，未禁用 pathspec 元字符。`--` 防止选项解释，但不使路径变为字面量。
- **建议：** 默认 file 严格按字面路径处理，例如使用正确位置的 `--literal-pathspecs` 或等效机制；若要支持 glob，应另设明确参数，不让普通路径隐含通配语义。

**Codex 验收用例：**

1. 特殊文件名至少含 `*`、`?`、`[`、`]`、空格、Unicode；每个都有可能被通配误选的邻居文件。
2. 目标干净、邻居修改时，目标 diff 必须为空；两者都修改时仅返回目标。
3. staged=true/false、已删除的已跟踪目标、子目录相对路径分别验证。
4. 独立使用 `git --literal-pathspecs diff` 作为预期结果来源，不用被测 git_diff 自己生成 oracle。
5. 现有禁用 external diff/textconv 和工作区边界策略不能退化。

## 6. 与上一版本的综合对比

| 维度 | 对比结论 |
|---|---|
| 修复兑现 | 三个旧问题均有工具调用和结果证据，不能只归功于描述更新 |
| 写入安全 | 严格参数校验明显改善；错误拼写不会进入有副作用操作；仍有 BOM 非目标字节变化风险 |
| 错误恢复 | 参数、范围、并发忙及未知工具的结构化信息显著改善；已测错误均可统一解析 |
| 任务控制 | 跨会话、超时、取消继续可用；幂等 hint 一致；输出截断含义更清楚 |
| 能力发现 | 权限命名、临时目录和 diffEmpty 语义更明确；工具总数不变，没有为修复增加重复工具 |
| 正常开发流程 | 同样的小项目修正、单测、Git 普通路径流程未见退化 |
| 新缺陷归因 | LB-004/LB-005 为新增测试发现；上轮缺少相同样本，**无法判定首次出现版本** |
| 版本可追溯性 | experience 版本能区分本轮，但主版本仍同名；建议补充 build/commit 标识 |
| 性能/长期可靠性 | 本轮工具端到端中位约 0.376 秒，0.308–4.649 秒，含有意等待；不能据此宣称比上轮更快或长期稳定 |

**整体 Agent 体验确实提升。** 这次改动解决了上轮最重要的“参数看似预览却落盘”风险，并改善自动恢复能力。但文件保真和工具返回内容范围依然需要更强的语义验证，仅通过 JSON schema 不足以证明工具结果正确。

## 7. 下一轮优化顺序与未测边界

### 建议 Codex 的顺序

1. **P1：先修 LB-004。** 将读取、补丁、dryRun、no-op 的 BOM/字节/SHA 策略统一，补充字节级测试矩阵。
2. **P2：修 LB-005。** 明确 file 是 literal path；同时覆盖 staged/deleted/subdirectory，防止普通 Git 场景回归。
3. **P2：提供可审计构建标识。** 在 connection_info/serverInfo 中补充版本或构建标识，便于把测试报告准确对应到一次 Codex 修改；不要暴露主机敏感环境。
4. **持续回归：** 保留本轮已解决的严格输入、结构化错误、幂等性和输出字段断言；不再重复列为未修需求。
5. **后续维护窗口：** 用户授权后验证运行时重启、网络中断导致写入结果不确定、较长任务/大仓库和配额；不要用破坏性压力测试替代真实任务。

### 本轮未验证

- 服务/设备重启、会话超时过期、断网或连接丢失时的不确定写入、SSE 分支、跨平台原生连接器挂载。
- 完整沙箱安全审计、权限撤销、恶意仓库/钩子攻击、设备访问、网络隔离。
- 交互终端/桌面未提供；没有进行二进制上传下载或 C/C++ 外部依赖构建。
- 内部 symlink 拒绝及祖先 gitignore 的专项旧断言本轮未重跑；基础路径拒绝和当前目录忽略开关仍已验证。
- 没有把命令退出 1 的编码断言失败算作命令执行工具故障：命令工具正确返回失败，失败揭示的是文件字节不符合预期。

**使用建议：** 可继续用于明确授权、隔离目录中的非交互开发；在 LB-004 修复前，对 BOM 文件不应信任 read_file→apply_patch 的字节保真。对特殊 Git 文件名需独立字面路径验证。没有证据支持本轮已达到全面无人监督生产就绪。

## 8. 交付与复现材料

[下载 R2 脱敏证据与回归材料](LocalBridge-MCP-R2-证据与回归材料.zip)

包含当前工具定义、与上轮 schema 差异、**261 行**原始请求/响应证据、离线审计、实际执行阶段脚本、日志及复测说明。证据中的请求参数和返回值可用于精确还原失败，不包含私密端点路径或会话 ID。

本轮唯一目录已删除，私密连接信息不进入交付包；共享 scratch 父目录和服务内存里的已完成作业历史保留。下一轮应重新获得目录授权并新建唯一子目录，不复用本轮 run.json 的已清理路径。
