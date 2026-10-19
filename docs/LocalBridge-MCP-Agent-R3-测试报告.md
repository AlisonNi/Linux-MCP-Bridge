# LocalBridge MCP — R3 回归测试与 Agent 使用体验报告

## 结论摘要

**R2 的 LB-004（BOM 读写/补丁保真）和 LB-005（Git 字面路径筛选）在原始复现及扩展样本中均已修复。R1 的 LB-001～003 抽查未见退化。**

本轮完成了“CSV → Decimal 金额汇总 → JSON”的多文件 Python 开发任务，包括基线测试、主动注入错误、定位、修复、复验和 Git 审查。核心任务闭环可用。

**新确认 1 项 P2：LB-006，`search_files` 仍剥离文件开头的 BOM，与已经保真读取的 `read_file` 不一致，产生漏检及错误的首行正则匹配。** 未在已测范围内发现 P0/P1；这不是全面安全保证。

- 实际重新发现并调用 **16/16 工具**。
- **178 次 tools/call，27 个本轮提交的远端命令作业**。
- **157 次非错误工具响应**均通过当前 outputSchema 校验；21 次 `isError` 为预设非法输入、版本/并发冲突及清理确认，不是 21 个产品缺陷。
- **40 项离线证据断言：37 通过、3 失败**；3 项失败均属于 LB-006，不是 3 个独立缺陷。
- 本轮独立目录已清理，未修改 MCP 源码或已有业务项目文件。

## 1. 测试环境、连接与授权

### 1.1 环境

| 项目 | 实际结果 |
|---|---|
| 平台 | Arena.ai Agent Mode |
| 原生连接器 | 重新查询 `localbridge` 返回 `unsupported`，属于平台入口限制 |
| 实际接入 | Arena Bash 内的 Python 客户端直接发送真实 MCP JSON-RPC/HTTP 请求；没有把 Arena 本机执行当成远端结果 |
| MCP | `2025-03-26`、streamable-http；本轮实际响应为 JSON，未验证 SSE 分支 |
| 服务名称/版本 | `localbridge-linux / 0.5.2-dev`；主版本字符串与 R2 相同 |
| agentExperienceVersion | **5**，R2 为 4 |
| 新增构建身份 | `buildInfo.kind=startup-source-sha256`；sourceFileCount=24；Node v24.21.0 |
| sourceId | `sha256:5fa7f5442d7ed005e3a85a4914cf6f098dcda57fe3e7042571818babb00ab958` |
| 功能测试 runtimeInstanceId | `216933eb-b3be-4099-9c59-5342932d98ba` |
| 远端系统 | Linux `5.10.160 aarch64`、Python `3.8.10`、Git `2.25.1`，均通过远端命令取得 |
| 工作区 | `/home/cat/Projs/yolo`，工具路径为 workspace-relative |
| 权限/模式 | read/write/commands/git 开启，commandsEnabled=true、hostShellAllowed=false、sandbox；非交互 Bash |
| 任务约束 | 最多 4 个共享并发命令；最长 600 秒；waitMs 最长 10000 毫秒；任务归属工作区、状态保存在内存 |
| 功能测试使用的端点 | `https://started-life-advantages-beings.trycloudflare.com/mcp/<REDACTED>` |

sourceId 是**服务自报的启动源码摘要**，本轮验证了字段存在且在功能测试期间稳定，未读取 MCP 源码来独立重算，因此不将它当作第三方代码完整性认证。

### 1.2 连接过程与时间线

均为 2026-10-15，Asia/Shanghai：

1. **10:18–10:19**：将用户被换行拆开的 URL 拼接，成功初始化 `grammar-screensaver-stanley-refer` 端点并发现工具。
2. 等待本轮目录授权后，客户端私有连接文件缺失，首先在本地重新配置。该次本地导入错误没有发送 MCP 请求，不是服务缺陷。
3. **11:22**：旧端点的 initialize 返回 **HTTP 530 / Cloudflare 1033**：`Cloudflare is currently unable to reach it`。此时尚未提交任何远端写入。
4. 用户确认旧隧道已断并提供新地址。**14:54** 新端点重新初始化成功；sourceId 与旧端点相同，runtimeInstanceId 已变化。
5. **14:54–14:55** 完成修复验证与开发场景；用户要求继续后，**15:14–15:17** 复核作业状态、补测边界并清理。

本轮共 17 次成功初始化、1 次旧端点初始化失败。**没有把端点更换说成“服务自动恢复”，也没有据此认定 MCP 功能回归。** 这段跨度包含等待和会话暂停，不是连续数小时稳定性测试。任务跨会话测试是在新端点同一运行时内另行实际完成的。

### 1.3 `/tmp` 限制与本轮重新授权

没有自动沿用 R1/R2 的授权。当前文件工具仍不能访问工作区外的 `/tmp`，每条沙箱命令的 `/tmp` 又独立。发现冲突后向用户询问，用户本轮明确允许在 `.localbridge-tasks` 下创建唯一子目录。

```text
/home/cat/Projs/yolo/.localbridge-tasks/qa-r3-c4f12cc025
```

所有被测文件、两个临时 Git 仓库及执行 cwd 均位于该独立目录内；单测的 `TemporaryDirectory` 使用沙箱私有临时空间。未读取敏感凭据、修改原项目或系统配置，未运行远端网络操作、安装依赖或进行压力测试。读取了服务发现的 `rk3588-safe-edit` 指导文件。

清理时先检查本轮作业已结束，再验证目录名、非符号链接、父目录与 `QA_OWNER.txt` 归属标记。仅删除本轮子目录，**保留共享 scratch 父目录和服务作业历史**。共享作业列表可能包含别的任务；报告只按本客户端实际提交的 jobId 统计本轮命令。

## 2. 实际工具发现

重新执行 tools/list；没有新增或删除工具名称。相较 R2，工具定义变化集中在 `connection_info`、`read_file` 和 `git_diff`，完整定义与差异文件随证据交付。

| 工具 | 调用数 | 本轮实际覆盖 |
|---|---:|---|
| connection_info | 5 | 构建摘要、版本、运行时与任务约束 |
| workspace_info | 2 | 权限、根目录、scratch 和沙箱边界 |
| list_skills | 1 | 发现指导文件 |
| get_skill | 1 | 读取已发现的 skill |
| write_file | 42 | 文件/父目录创建、整文件回写、并发 CAS |
| read_file | 42 | 内容、SHA、BOM、分页、非法参数、路径异常 |
| apply_patch | 12 | BOM 保真、no-op、dryRun、错误注入与修复、旧 SHA 拒绝 |
| list_directory | 4 | 项目分页、清理后的不存在确认 |
| find_files | 2 | Python 模块发现、祖先 gitignore |
| search_files | 12 | 代码定位、字面/正则、忽略规则、BOM 一致性 |
| git_status | 2 | 基线干净、修复后仅计划文件变化 |
| git_diff | 12 | 字面特殊文件名、暂存、删除、子目录及项目审查 |
| run_command | 29 | 系统查询、Git、Python、字节 oracle、错误/超时；其中 2 次参数拒绝，实际启动 27 作业 |
| list_commands | 5 | 恢复状态、跨会话查找、清理前后检查 |
| get_command_output | 5 | 取消、跨会话恢复、输出截断/抑制 |
| cancel_command | 2 | 同一作业重复取消 |

新增/调整说明已实际核对：

- `read_file` 返回 `hasUtf8Bom`，说明完整文件是否有首部 BOM；第二页仍保持该元数据，但不会在第二页人为插入 BOM。
- `git_diff.file` 明确写为 literal path，不做 glob/pathspec 展开。
- `connection_info.buildInfo` 提供启动源码摘要，解决 R2 中版本追踪不够明确的使用痛点。
- Git 写入仍经授权 Bash 完成；没有把它说成新增专用 Git 写工具。也未发现交互终端或桌面工具。

## 3. 历史问题修复验证

| 编号 | 上轮问题 | R3 实际复测及证据 | 判定 |
|---|---|---|---|
| LB-001 / P1 | 未知字段被忽略，dryrun typo 导致写入 | 顶层 dryrun、嵌套 hunk unknown、read_file 额外字段均 INVALID_ARGUMENT；回读 typo 文件仍为 before，SHA 不变 | **已修复，未见退化** |
| LB-002 / P2 | 错误格式不统一、恢复提示不足 | 所有 21 次已测工具错误均有结构化 error；范围/类型错误明确；三轮竞争实际触发 FILE_BUSY，有等待 100–500 ms、协调、重读与不盲重放建议 | **已修复，已测路径未退化** |
| LB-003 / P2 | cancel 幂等说明与 hint 不一致 | 当前 hint=true；第一次请求终止，最终 reason=cancelled；第二次 cancelRequested=false、仍 killed | **已修复，未见退化** |
| LB-004 / P1 | read_file 隐藏 BOM，补丁丢 BOM，no-op 提议元数据失真 | 使用相同 R2 CRLF/LF 样本及独立字节校验；BOM 保留，no-op SHA/字节不变，whole-file roundtrip 也通过 | **已修复：原读写/补丁范围** |
| LB-005 / P2 | git_diff.file 把字面文件名当 pathspec | 原 `literal*.txt` 场景及 `?`、方括号、Unicode/空格子目录、暂存、删除扩展均正确；非空 diff 与原生 Git 字面路径输出逐字相等 | **已修复** |

**边界说明：** LB-004 原始复现不涉及 search_files。本轮原读写/补丁缺陷确实修好，但搜索链路仍存在相关编码不一致，另以 **LB-006** 跟踪。不能由“LB-004 已修复”推导所有文本工具均已保真。

### 3.1 LB-004 的同条件证据

本报告 E#### 指 **R3 `evidence.jsonl` 的 1-based 行号**。

**R2 相同 CRLF 样本，E0026–E0032：**

```text
输入：\uFEFFfirst\r\nsecond\r\n，18 字节
修改：second → SECOND
实际原始 hex：efbbbf66697273740d0a5345434f4e440d0a
实际字节数：18
```

`read_file.content` 保留 U+FEFF；`hasUtf8Bom=true`。dryRun 后回读仍为原版本；正式补丁结果 SHA 与远端 Python `read_bytes()`/hashlib 相同，字节断言 exit=0。

**R2 相同独立 Python LF 样本，E0033–E0040：**

```text
原文件：EF BB BF + alpha\nunchanged\n，19 字节
no-op：unchanged → unchanged
previousVersion = proposedVersion
= sha256:83287d85f7db0e8886600ec36fe74a6dc582fe4df670e35f1d2a313fd431d3a3
bytesBefore = bytesAfter = 19
```

正式 no-op 的 `version` 也为原 SHA；随后 `alpha → ALPHA` 仍保留 BOM，原始字节断言通过。相比 R2，不再出现“实际未变却提议 16 字节”的矛盾。

扩展验证：BOM-only 文件为 3 字节；maxBytes=2 返回 LINE_LIMIT，maxBytes=3 返回 U+FEFF；双 U+FEFF 前缀读回不丢字符；第二页 BOM 元数据、完整文件回写均正常。

### 3.2 LB-005 的同条件证据

E0059–E0066：邻居文件已变、目标未变时，以下目标的 diff 正确为空：

- `literal*.txt` 与邻居 `literalX.txt`；工作树及暂存区。
- `query?.txt` 与 `queryA.txt`；工作树及暂存区。
- `bracket[1].txt` 与 `bracket1.txt`；工作树及暂存区。
- 从 `子 目录` 查询 `sp ace*.txt`，不误选 `sp aceX.txt`。

E0069/E0070：实际修改 `literal*.txt` 后，仅返回该目标，MCP diff 与 `git --literal-pathspecs diff -- 'literal*.txt'` 输出完全一致。

E0071/E0072：删除 Unicode/空格子目录内的已跟踪字面星号文件后，MCP 与同目录原生 Git 对照完全一致。

## 4. 完整开发任务与核心回归

### 4.1 场景：带 BOM CSV 的销售金额汇总器

不是只运行 echo，也不是重复上轮单函数项目。本轮建立：

```text
project/
  sales_report/{__init__.py,core.py,__main__.py}
  fixtures/{sales.csv,invalid.csv}
  tests/test_core.py
  README.md、PLAN.md、.gitignore
```

功能：用 `csv` 读取带 BOM/CRLF 的 CSV，用 `Decimal` 按行四舍五入到分，按 SKU 汇总并输出 JSON。零外部依赖。

实际闭环：

1. 写入模块、CLI、样本和 6 项单测；通过目录、glob、README/PLAN 了解结构。
2. 在本轮项目内初始化 Git，使用临时提交身份、禁用 hooks/签名，建立正确基线。**6/6 单测通过，Git 干净**。
3. 通过版本补丁主动把 `rounding=ROUND_HALF_UP` 改成 `ROUND_DOWN`。
4. 重跑得到 **6 项中 2 项失败、exitCode=1**：1.235 被舍为 1.23，以及重复 SKU 的 0.005 明细累计错误。
5. search_files 定位 ROUND_DOWN，read_file 获取最新源码与 SHA；dryRun → 回读 → 实际 patch 修复。
6. 故意再次使用旧 SHA，得到 STALE_FILE，无覆盖发生。
7. **6/6 单测再次通过，py_compile 成功**；CLI 输出 result.json，由文件工具读取，再由独立 Python 断言：

```json
{"items":{"book":"4.20","苹果":"1.24"},"total":"5.44"}
```

8. 非法负数量输入返回 **exit=2，stderr=`input error: negative price or quantity`**；随后有效输入运行成功，验证连续任务可恢复。
9. 版本校验更新 PLAN，检查 Git：核心代码已恢复基线、diff 为空；只有 PLAN 修改。暂存 PLAN 后，git_diff(staged=true) 准确显示完成记录。
10. 补测结束再次运行 6 项单测和 CLI，仍通过。

这是受控注入的应用层错误，不算 MCP Bug。命令工具正确返回失败码和诊断，是该场景通过的组成部分。

### 4.2 回归结果表

| 编号/能力 | 实际操作 | 预期 | 实际结果 | 状态 |
|---|---|---|---|---|
| 连接发现 | 新端点重新 initialize/tools/list/info | 能识别当前能力 | 16 工具，experience=5、buildInfo 可见 | 通过；旧隧道故障单列 |
| 文件/目录 | 文件与父目录创建，分页浏览项目 | 内容/结构可用 | 中文路径、文件组织与两页目录正常 | 通过 |
| 项目探索 | find_files + read_file + search_files | 找到 Python 模块和错误位置 | 能定位模块、舍入表达式及执行命令 | 通过 |
| LB-004 相关 | BOM LF/CRLF/no-op/dryRun/整文件回写 | 保真且返回值真实 | 原始字节、SHA、大小及 BOM 元数据一致 | 通过 |
| LB-005 相关 | 特殊字面文件名、暂存、删除、子目录 | 不扩展到邻居文件 | 与原生 Git literal oracle 一致 | 通过 |
| 代码闭环 | 正确基线→人为故障→定位修复→复验 | 状态连续，可完成任务 | 6 通过→2 失败→6 通过，JSON 独立验证正确 | 通过 |
| Git 管理 | init/commit/status/unstaged/staged diff | 变更归属准确 | 基线干净；修复后仅 PLAN 有差异 | 通过 |
| 旧版本保护 | 重放已使用的旧 SHA 补丁 | 拒绝，不覆写 | STALE_FILE | 通过 |
| 类型/空参数 | 空 command/pattern、字符串行号、null 字节限制、timeout=0、limit=0 | 执行前拒绝 | INVALID_ARGUMENT，结构化 field/constraint | 通过 |
| 缺失路径/任务 | 缺失文件、未知 jobId | 清楚拒绝，可继续 | ENOENT/JOB_NOT_FOUND；后续正常调用可用 | 通过 |
| 错误退出 | stdout/stderr 分流，exit 7 | 不误报成功 | exitCode=7、两流内容准确 | 通过 |
| 超时 | 1 秒超时，后续本应打印标记 | 终止，无尾标记 | reason=timeout、killed、无 BAD_AFTER_TIMEOUT | 通过 |
| 取消/幂等 | 运行作业→取消→poll→再取消 | 正确终止，重复安全 | cancelled/killed；第二次未再次请求取消 | 通过 |
| 跨会话 | running job→关会话→新会话 list/poll | 不重启命令也可完成 | 同 jobId 输出 cross-session-done，exit=0 | 通过 |
| 大输出 | 约 70 KB 输出、限头尾、tailChars=0 | 首尾可用，截断含义清楚 | HEAD/TAIL 标记、buffer truncation、outputIncluded=false 正确 | 通过 |
| 并发写 | 3 轮两会话竞争同 SHA | 每轮仅一方成功 | 3 轮均一方成功、一方 FILE_BUSY；回读为胜方内容 | 通过（有限样本） |
| 软链接限制 | 自建指向自有文件的链接→read_file | 按文档拒绝 | PATH_DENIED: symlink | 通过 |
| 祖先忽略规则 | 从子目录搜索父 .gitignore 排除项，再关闭忽略 | 默认不可见，关闭可见 | find/search 均正确；R2 未测项本轮补上 | 通过 |
| 搜索编码一致性 | BOM 字面量、首行锚定 regex、BOM-only 文件 | 与保真 read_file 相符 | 首个 BOM 漏检，错误首行匹配，truncated=false | **失败：LB-006** |
| 新 buildInfo | 多会话读取构建摘要 | 可追踪启动版本且稳定 | sourceId 稳定，运行时更换可区分 | 通过（元数据验证） |
| 清理 | 检查作业、校验归属、删除、复查 | 只删除本轮唯一目录 | 清理 exit=0；目录 ENOENT，最终无 running job | 通过 |

本轮没有机械重跑全部历史用例；不能把未复测项自动当作 R3 通过。40 项离线断言对应本轮明确选择的证据，不应直接与 R2 的 44 项计算“通过率提升”。

## 5. 新问题：LB-006 / P2

### 问题描述

**`search_files` 对首部 UTF-8 BOM 的处理与 `read_file` 不一致。**

read_file 已保留原始 U+FEFF 并给出 hasUtf8Bom；search_files 仍忽略文件开头的一个 U+FEFF，但保留行中 U+FEFF。在字面搜索及首行锚定正则中，出现看似正常、`truncated=false` 的漏检或错误匹配。

**状态：已复现，单文件缩小范围后再次复现，独立字节 oracle 确认。** 未对 R2 运行相同 search 用例，无法判断其引入版本；不能简单称为本次改动新引入。

### 最小复现

在获准的独立目录中创建两个 UTF-8 文件：

```json
{"path":"<TEST_DIR>/encoding/bom-search.txt","content":"\ufefffirst\ninside\ufeffmarker\n","expectedVersion":"new","createParents":true}
{"path":"<TEST_DIR>/encoding/only-bom.txt","content":"\ufeff","expectedVersion":"new"}
```

1. `read_file(bom-search.txt)` 返回：

```json
{
  "bytes":25,
  "hasUtf8Bom":true,
  "content":"\ufefffirst\ninside\ufeffmarker\n"
}
```

2. 字面量搜索：

```json
{
  "path":"<TEST_DIR>/encoding",
  "include":["bom-search.txt"],
  "pattern":"\ufeff",
  "caseSensitive":true
}
```

**预期：** 命中行 1、2。  
**实际：** 仅命中行 2：`inside\ufeffmarker`；`truncated=false`、`reason=null`。

3. 同一 include，设置 `pattern="^\ufefffirst$",isRegex=true`。

**预期：** 命中行 1。  
**实际：** `matches=[]`，没有截断或其他限制提示。

4. 对 `only-bom.txt` 字面搜索 U+FEFF。

**预期：** 命中行 1。  
**实际：** `matches=[]`；而 read_file 可读取完整 3 字节 BOM。

额外对照：`^first$` 同时匹配普通文件和带 BOM 的首行；双 U+FEFF 文件的首行搜索文本只保留一个 U+FEFF，说明不是所有 U+FEFF 都被过滤，而是首部单个字符被去除。

### 独立证据

- 广范围初次复现：**E0140–E0143**。
- 缩小至单文件复现：**E0218–E0221**。
- 原始 UTF-8 字节检查：**E0144、E0222**。

E0222 使用 `Path.read_bytes().decode('utf-8')`，并对简单的同语义表达式检查，输出：

```json
{"literal_lines":[1,2],"regex_lines":[1],"only_bom_literal":true}
```

远端命令 exitCode=0。不是正则引擎复杂语法差异，不是搜索结果上限，不是文件被忽略，也不是客户端显示隐藏字符造成的假象。

### 影响与严重度

- **P2：只读结果正确性和跨工具契约问题。** 没有发生文件破坏，故不提升为 P1。
- Agent 若依赖“无匹配且未截断”判断文件没有某字符或锚点，可能形成错误结论。
- 从搜索结果提取首行文本再组合其他工具时，处理的是隐式归一化视图，而不是 read_file 所见原文。
- 若产品确实希望搜索忽略 BOM，应显式声明并提供区分原始文本的方式；当前工具说明只称字面量/正则搜索，没有告知该归一化语义。

### 可能原因（未通过源码验证）

读/补丁路径已更新为保留 BOM，而搜索路径或搜索 worker 仍使用默认吞掉首部 BOM 的解码行为。不能仅凭行为推断具体函数或代码行。

### 建议修复与 Codex 验收门槛

优先统一 read/search 的 UTF-8 解码及 BOM 策略，保留首部 U+FEFF，不要误删行中 U+FEFF。若保留搜索归一化模式，应显式可选并返回说明，原始文本搜索仍须可用。

新增自动化契约测试：

1. BOM+LF、BOM+CRLF、BOM-only、双 U+FEFF、行中 U+FEFF、无 BOM 对照。
2. literal U+FEFF 必须找出全部包含该字符的行；`^\uFEFFfirst$` 必须命中真实首行；`^first$` 在原文模式不能误匹配 BOM 首行。
3. search 返回的原始 line text 与 read_file 对应行一致，仅允许移除行结束符，不隐式去除内容字符。
4. 文件过滤、caseSensitive、正则和结果截断组合测试；缺少匹配不能由截断掩盖。
5. LB-004 的 read/write/patch/no-op 字节保真测试继续通过，避免为了搜索便利重新隐藏 BOM。
6. 默认正常代码搜索、祖先 gitignore 与二进制跳过策略不退化。

## 6. R2 → R3 对比与优先级建议

| 维度 | R2 | R3 结论 |
|---|---|---|
| BOM 读/改 | 丢首部 BOM，no-op 提议 SHA 不实 | 原始用例及扩展通过；不再作为未修 LB-004 |
| Git file 参数 | 含 `*` 时误选邻居 | literal 语义实际生效；扩展 `?`/方括号/子目录/删除通过 |
| 文本工具组合 | 未覆盖 BOM 搜索 | 新发现 LB-006；读写已修，搜索契约尚未统一 |
| 版本可追踪性 | 同 `0.5.2-dev`，缺构建身份 | experience=5，加 buildInfo/sourceId；有实用改善，但只是服务自报启动摘要 |
| 参数与错误 | R1 问题在 R2 已解决 | 抽查保持，FILE_BUSY 的恢复提示实际可用 |
| 多步骤开发 | 均值计算小项目修复 | 完成更完整的 BOM CSV、Decimal、CLI、6 单测与 Git 闭环 |
| 任务控制 | 超时/取消/会话恢复可用 | 代表性回归通过；不等于验证服务重启后的作业恢复 |
| 连接可靠性 | R2 新端点无中途阻塞 | R3 旧 Quick Tunnel 失效，用户更换端点后继续；属于连接/部署问题，不能混入功能缺陷 |

### 下一轮建议

1. **P2 / 必做：修 LB-006**，以跨工具文本一致性为验收重点，不只补单函数测试。
2. **P2 / 集成可靠性：改善临时隧道失效后的操作指引。** 本轮用户必须提供新地址才能继续。可明确当前端点获取、健康检查及重新连接后的 runtime/source 身份检查流程；此项是部署/体验建议，不是已证实的 MCP 内部 Bug。
3. **继续保留已修复断言。** 不再重复提出严格参数、cancel hint、BOM patch、literal Git 等已解决事项作为“新需求”；将其固定为每版门槛。
4. **在维护窗口授权后再测**：运行时重启/权限撤销、真实断网时写入结果不确定、会话过期、长期任务和大仓库。不要从一次隧道不可达推断这些能力已测试。

## 7. 综合评价与未测范围

**当前服务能够在明确授权的隔离工作区内支持实际、多步骤、非交互式 AI Agent 远端开发。** 本轮任务中，工具选择、最新版本获取、可控失败定位、修复验证、CLI 结果读取和 Git 审查可以形成连贯工作流；未知参数、过期 SHA 和并发写入保护没有为了“方便”被绕开。

已有改进不是只改描述：BOM 字节 oracle 和 Git literal oracle 实际通过，新的构建摘要也使测试材料更可追踪。

**距离稳定易用的关键差距：** 跨工具语义必须一致，特别是“搜索没找到”这种影响 Agent 决策的结果；另外临时隧道生命周期和运行时重连需要清楚的运维衔接。当前证据不足以宣称全面生产就绪或长期无人监督可靠。

本轮未测或未重复的范围：

- 服务重启后的任务状态、网络中断时已提交写操作的结果不确定、权限撤销、会话过期、SSE、Arena 原生连接器挂载。
- 沙箱逃逸、恶意仓库、硬件设备、网络隔离、安全凭据访问；这些不在本轮授权测试内。
- C/C++ 构建、外部依赖安装、交互终端、桌面功能、压力/满配额测试。
- R2 的某些专项（如超时孙进程标记、全部 patch conflict 组合、所有深度/结果上限）本轮没有重跑，不标记为 R3 通过。

## 8. 清理和交付

- E0229：归属校验后删除本轮唯一目录，exitCode=0，输出 `QA_TEST_DIRECTORY_REMOVED`。
- E0230：list_directory 返回 ENOENT，确认目录不存在。
- E0231：作业列表无 running job；未清空共享历史，未停止非本轮作业。
- 证据共 **232 行**。17 个成功会话与 1 次旧隧道失败均保留；私密 MCP 路径和会话 ID 不进入交付包。

[下载 R3 脱敏证据与回归材料](LocalBridge-MCP-R3-证据与回归材料.zip)

包含当前 tools schema、R2→R3 定义变化、原始请求响应、离线断言、实际开发/修复/边界脚本和复测说明。后续请沿用 LB-001～006 编号，并保持“已复现缺陷、未测能力、部署阻塞、客户端问题”分开记录。
