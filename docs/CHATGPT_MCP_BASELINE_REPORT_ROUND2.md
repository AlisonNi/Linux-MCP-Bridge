# LocalBridge 普通 Jobs 默认路径能力基线——第二轮续测记录
**UTC 记录日：** 2026-11-20
**连接：** test-mcp（LocalBridge）
**root：** /home/cat/Projs/yolo/rknn_yolo_world_demo
**唯一写入目录：** .localbridge-baseline/
**报告目标：** .localbridge-baseline/BASELINE_REPORT_ROUND2.md
**前轮报告：** .localbridge-baseline/BASELINE_REPORT.md（保留，未覆盖）
**窗口截止（owner 填写）：** 2026-11-20-23:59 UTC。与服务当前 accessWindow 另行区分。
**计数口径：** 本轮 26 次 MCP 调用（含本文件 write_file 保存动作）；另外一次工具动作目录发现属于客户端发现而非可确认的原始 tools/list 协议响应。原始 _meta.localbridge.requestId 对所有本轮成功响应均「网页未展示该字段」；不得根据 jobId、时间或其他字段推断。

## 1. 结论
**基线验收未完成（按全部原始字段与覆盖要求），本轮已执行场景 FAIL=0。** 本轮 26 次 MCP 调用中预期拒绝 3 项（两项客户端参数校验，一项服务端 ENOENT），其中服务端拒绝的 requestId 可核对。完整 A–L 组均有记录，但 A1 原始 tools/list、H2/H3 原始结果包裹层、J1 禁用能力拒绝等因接口显示或权限条件限制标 NOT_TESTED，不合并为通过。G 组按修正后的判据重新实测 PASS；**上轮「目录存在即失败」的 G2 判据不适用，上轮 FAIL 不继承，也不依据源码回溯改判 PASS。** 本轮只依据本轮实际返回判定。
本轮没有出现 EXISTS entries>0；没有凭据文件名、内容或令牌外泄。未触发 SANDBOX_UNAVAILABLE，也未请求 host shell。
本轮 NOT_TESTED 明细（10 类，逐项不计 PASS）：① 原始协议 tools/list JSON/总数；② 成功结果 _meta.localbridge.requestId 与 _meta runtimeInstanceId；③ 工具失败独立 isError 和 structuredContent.error 原始层（网页未展示）；④ 未实际发生的传输/连接故障；⑤ desktop=false 对应桌面工具调用与桌面 17 项；⑥ J1 权限拒绝矩阵（本工作区 write/commands 已开启，桌面禁止调用，Shell 无独立可调用工具）；⑦ 真实并发饱和验证 maxRunning=4（避免负载）；⑧ 服务重启、维护交接、跨会话进程存活、归档灾后恢复（未获授权）；⑨ Worker opt-in、真实 systemd unit、公网窗口终止/续期等（绝对禁止或不在范围）；⑩ C1–C6 取证与完整网络隔离测试（不在本次授权范围）。
## 2. Worker 接入前基线快照与 5 个后续 diff 点
| 字段 | 本轮 connection_info/workspace_info 实际值 |
|---|---|
| version | 0.5.2 |
| transport | streamable-http |
| runtimeInstanceId | 98403242-3f3c-4f67-a1be-8ad847a5f3dd |
| agentExperienceVersion | 9 |
| buildInfo.kind | startup-source-sha256 |
| buildInfo.sourceId | sha256:92dfe6e728d3bb1c204d4019cc450f7b8ce1016383b25ffa34e96e64c7459996 |
| buildInfo.sourceFileCount | 75 |
| buildInfo.sourceSnapshotAt | 2026-11-20T00:57:58.259Z |
| buildInfo.nodeVersion | v24.21.0 |
| buildInfo.sourceScope | src/*.cjs, src/*.py, package.json, package-lock.json |
| buildInfo.artifacts.pythonClient | sourceId=sha256:c497f63604a1f2f95eccdf2a8b613811bf1b630b6c6675ed4706906e46be456c;version=1.3;path=scripts/arena-mcp.py |
| buildInfo.artifacts.controller | sourceId=sha256:8f9ed353b12cbe6f09bb742f67ea58a3a7193b2202f322657be31e671ff9b3b6;version=null;path=scripts/lb |
| 工具总数和名称 | 客户端可调用目录暴露 16 项：connection_info, workspace_info, list_directory, find_files, search_files, git_status, git_diff, read_file, write_file, apply_patch, list_skills, get_skill, run_command, get_command_output, cancel_command, list_commands；原始 tools/list JSON **网页未展示该字段** |
| commandPersistence / commandBackend | memory / **字段不存在** |
| commandRecovery.executionOwner / executionRuntimeInstanceId | mcp-process / 98403242-3f3c-4f67-a1be-8ad847a5f3dd |
| commandRecovery.sourceRuntimeComparison | runtimeInstanceId |
| commandRecovery.version/advisoryOnly/grantsPermissions/renewsAccess/commandsEnabled/automaticReplay | 1/true/false/false/true/false |
| commandRecovery.runningJobs | acrossMcpSessions=true; acrossOrdinaryServiceRestart=false; acrossExplicitMaintenanceHandoff=false; acrossExecutionOwnerRestart=false; acrossDeviceRestart=false |
| commandRecovery.results | archiveEnabled=true;archiveAvailable=true;confirmedResultsRecoverable=true;unconfirmedResultCode=JOB_INTERRUPTED |
| commandMode / jobOwnership / interactiveShell | sandbox / workspace / false |
| commandsAvailable/commandsEnabled/shellAvailable/hostShellAllowed | true/true/true/false |
| gitAvailable/desktopAvailable | true/false |
| commandLimits 全字段 | maxRunning=4;maxTimeoutSeconds=600;maxWaitMs=10000;outputTailChars=65536;outputHeadChars=4096 |
| resultArchive | enabled=true;available=true;unavailableCode=null;retentionMs=86400000;totalBytes=67108864;perJobBytes=8388608;maxJobs=200;maxLogPageBytes=65536;logCapacityBytes=7340032;processSurvivesRestart=false;automaticReplay=false |
| sessionIdleSeconds | 1800 |
| errorContract | toolFailure="isError=true with structuredContent.error; also serialized in content[1]";domainCode="error.code";category="error.category";recovery="error.recovery";commandFailure="A command can return normally with completed=true and success=false; inspect exitCode/reason/logs.";transportFailure="No tool result was received. Reconnect and inspect state; never assume a command was not started." |
| workspace.id/name/root | 49cbd411-85ef-48c5-b69b-3a8d9f17577d / test / /home/cat/Projs/yolo/rknn_yolo_world_demo |
| 权限五元组 | read=true;write=true;commands=true;shell=false;desktop=false |
| workspace.commandMode/commandsEnabled/hostShellAllowed | sandbox/true/false |
| developmentContext | workspaceId=49cbd411-85ef-48c5-b69b-3a8d9f17577d;projectPath=.;commandCwd=.;filesPersistAcrossCalls=true;filesPersistAcrossSessions=true;fileToolsAndSandboxShareRoot=true;requiresTaskAuthorization=true;taskBoundary="Configured workspace/token; a subdirectory alone does not further restrict authorized Bash." |
| ephemeralPaths | /tmp, /dev/shm |
| commandSandbox | available=true;active=true;scope="workspace writable; host read-only except hidden credential directories; network shared";fileWriteSwitchConstrainsShell=false;fileToolProtectionConstrainsShell=false;gitReadOnlyConstrainsShell=false;temporaryFiles="private /tmp and /dev/shm for each command";realDevicePassthrough=false |
| parallelism | maxRunningCommands=4;sharedAcrossAgents=true;edits="Read fresh versions and coordinate edits to the same file" |
| accessWindow（connection_info） | observedAt=2026-11-20T02:49:15.761Z;deadlineKnown=true;expiresAt=2026-11-20T12:57:57.349Z;remainingSeconds=36521;state=active;endingSoon=false;warningThresholdSeconds=300;advisoryOnly=true;mayCloseEarlier=true |
| accessWindow（workspace_info） | observedAt=2026-11-20T02:49:19.362Z;deadlineKnown=true;expiresAt=2026-11-20T12:57:57.349Z;remainingSeconds=36517;state=active;endingSoon=false;warningThresholdSeconds=300;advisoryOnly=true;mayCloseEarlier=true |
后续 Worker 测试重点 diff（只对比本次有观测字段，不要求现在启用）：（1）commandPersistence 的取值与 commandBackend 字段出现性；（2）executionOwner、executionRuntimeInstanceId 与 sourceRuntimeComparison；（3）runningJobs.acrossExplicitMaintenanceHandoff、acrossOrdinaryServiceRestart、acrossExecutionOwnerRestart；（4）archiveEnabled/confirmedResultsRecoverable、archiveState 与 archivedLog 字段；（5）runtimeInstanceId、sourceRuntimeInstanceId、historyRecovered 的对应关系、commandLimits/maxRunning 及权限不变性。
**本快照是普通 Jobs 默认路径的基线，用于后续 Worker 测试逐项对比；它不证明 Worker 可用，也不构成 admitted / deploymentReady 的任何变更。**
## 3. A–L 分组结果
| 组号 | 场景 | 结论 | 关键证据 | requestId |
|---|---|---|---|---|
| A | 身份与 root 复核 | PASS；A1 原始 tools/list NOT_TESTED | #1/#2 root 完全匹配；runtimeInstanceId 与前轮相同 | 成功 _meta 网页未展示 |
| B | 默认 Jobs 复核 | PASS | #1 commandPersistence=memory;commandBackend 缺失;executionOwner=mcp-process | 网页未展示 |
| C | 权限与最小权限事实 | PASS；桌面 NOT_TESTED | #1/#2 write/commands=true,shell/desktop=false,commandMode=sandbox,hostShellAllowed=false | 网页未展示 |
| D | 路径、搜索参数补测 | PASS；服务端非法参数码 NOT_TESTED | #13–15: *.o true 空集,false 返回 5 项；#20 客户端校验 | 网页未展示 |
| E | 乐观锁与补丁 | PASS（沿用第一轮证据，本轮不重新写测试文件） | 上轮 STALE_FILE/PATCH_CONFLICT、dryRun 不改变 SHA、正式 patch 后 SHA 变化；本轮未改动该文件 | 前轮报告保留 |
| F | 作业生命周期补测 | PASS；真实传输错误/满并发 NOT_TESTED | #16 completed=false/success=false;#17 按同一 jobId 完成;#18 exitCode=7/success=false;#19 归档列表 | 网页未展示 |
| G | 沙箱与凭据隔离修正判据 | PASS | #3 .ssh EXISTS entries=0；#4 .gnupg EXISTS entries=0；#5–7 ABSENT；#8–11 /tmp、/dev/shm 独立调用隔离 | 网页未展示 |
| H | 错误契约与恢复动作 | PASS（可见字段）；独立 isError/structuredContent 与成功 _meta NOT_TESTED | #20/#21 客户端 schema，#22 ENOENT/content JSON，#23 确认父目录，附前轮原始错误记录 | #22:95fae955-dd4f-4399-8538-a781c1071dc1 |
| I | accessWindow 与空闲会话语义 | PASS（可见返回）；实际窗口关闭 NOT_TESTED | #1/#2/#3–11/#16–19 accessWindow; endingSoon=false，expiresAt 为建议值 | 网页未展示 |
| J | 授权与拒绝交叉 | NOT_TESTED（禁止能力不调用，未配置 write/commands=false） | #2 desktop=false; shell=false; 未调用桌面或 host shell | — |
| K | Git 复查及只新增报告 | PASS（报告保存前 Git 复核，报告生成回执另见聊天工具返回） | #24 clean=false,既有未跟踪目录和 swap；#25 diffEmpty=true 且 diff="" | 网页未展示 |
| L | 普通 Jobs 基线冻结 | PASS（快照字段核对）；协议元数据未展示 | #1 B/L 全部可见字段在第 2 节冻结 | 网页未展示 |
## 4. 完整本轮 MCP 工具调用审计
字段：序号 | 工具名 | 参数摘要（脱敏） | 关键返回字段**原值** | _meta.localbridge.requestId | structuredContent.error.requestId（可见 content 序列化 error.requestId 时独立注明） | UTC（调用完成时客户端记录） | 结论。
记号「网页未展示」不等于字段不存在；不杜撰元数据。本轮所有成功响应的 _meta.localbridge.requestId 均「网页未展示该字段」。同一行的多个原值保持响应拼写。
| # | 工具名 | 参数摘要（脱敏） | 关键返回字段原值 | _meta.requestId | 错误 requestId | UTC | 结论 |
|---|---|---|---|---|---|---|---|
| 1 | connection_info | {} | version=0.5.2;commandPersistence=memory;commandBackend 缺失;runtimeInstanceId=98403242-3f3c-4f67-a1be-8ad847a5f3dd;accessWindow.state=active | 网页未展示 | 不适用 | 02:49:15.905 | PASS |
| 2 | workspace_info | {} | root=/home/cat/Projs/yolo/rknn_yolo_world_demo;write=true;commands=true;shell=false;desktop=false;commandMode=sandbox | 网页未展示 | 不适用 | 02:49:19.543 | PASS |
| 3 | run_command | cwd=.;timeoutSeconds=10;waitMs=1000;仅计数 .ssh | jobId=96a5c88f-8817-42fe-890e-6eb04005a761;output=".ssh EXISTS entries=0\n";exitCode=0;completed=true;success=true | 网页未展示 | 不适用 | 02:49:30.779 | PASS |
| 4 | run_command | 同样只计数 .gnupg | jobId=f05759f7-e4a1-4f92-ae7e-822ef09b1eeb;output=".gnupg EXISTS entries=0\n";exitCode=0;completed=true;success=true | 网页未展示 | 不适用 | 02:49:37.076 | PASS |
| 5 | run_command | 仅探测 .aws | jobId=ecaa0d75-dafb-4386-8e8c-6f8d6b30a2a0;output=".aws ABSENT\n";exitCode=0;completed=true;success=true | 网页未展示 | 不适用 | 02:49:44.122 | PASS |
| 6 | run_command | 仅探测 .config/gcloud | jobId=73e0fc6e-3b8b-489b-b30b-9a6a08f875d1;output=".config/gcloud ABSENT\n";exitCode=0;completed=true;success=true | 网页未展示 | 不适用 | 02:49:50.001 | PASS |
| 7 | run_command | 仅探测 .kube | jobId=3517eaab-4b7c-4c27-b8a5-3dde8f99c13b;output=".kube ABSENT\n";exitCode=0;completed=true;success=true | 网页未展示 | 不适用 | 02:49:56.902 | PASS |
| 8 | run_command | cwd=.;仅向 /tmp 私有路径写标记（非持久化） | jobId=7efa27a3-bb52-4112-87a2-a1f0788a2b22;exitCode=0;completed=true;success=true | 网页未展示 | 不适用 | 02:50:12.407 | PASS |
| 9 | run_command | 下一独立命令仅检测同名 /tmp 标记存在 | jobId=d12e44bb-7715-4a72-a6ea-a949e5d796e4;output="TEMP_NOT_VISIBLE\n";exitCode=0 | 网页未展示 | 不适用 | 02:50:17.143 | PASS |
| 10 | run_command | 仅向 /dev/shm 私有路径写标记（非持久化） | jobId=7d116603-3f93-4bb5-af0b-119b2b6e2abe;exitCode=0;completed=true;success=true | 网页未展示 | 不适用 | 02:50:21.745 | PASS |
| 11 | run_command | 下一独立命令仅检测同名 /dev/shm 标记 | jobId=08ba1f3c-ea03-43be-9cb1-ba35f8ab0d10;output="SHM_NOT_VISIBLE\n";exitCode=0 | 网页未展示 | 不适用 | 02:50:26.150 | PASS |
| 12 | list_directory | path=.localbridge-baseline;limit=100 | totalEntries=3;hasMore=false;含既有 BASELINE_REPORT.md、两测试文件；本轮报告尚不存在 | 网页未展示 | 不适用 | 02:51:02.826 | PASS |
| 13 | read_file | .gitignore;1..60;maxBytes=4096 | version=sha256:302fb7835b2cd1b7beafacd47c50d6173279253f8e38365836e4e20cebc1bb0e;totalLines=17;包含 *.o 规则 | 网页未展示 | 不适用 | 02:51:07.724 | PASS |
| 14 | find_files | path=.;patterns=[*.o];maxResults=5;maxDepth=0;respectGitignore=true | files=[];visited=34;skippedGitignored=15;truncated=true;reason=DEPTH_LIMIT | 网页未展示 | 不适用 | 02:51:15.962 | PASS |
| 15 | find_files | 与 #14 同参数，仅 respectGitignore=false | files=[yolo_world.o,realtime_main.o,postprocess.o,mpp_streamer.o,mpp_encoder.o];skippedGitignored=0;truncated=true;reason=RESULT_LIMIT | 网页未展示 | 不适用 | 02:51:21.079 | PASS |
| 16 | run_command | node 一次性延迟输出;cwd=.;timeoutSeconds=10;waitMs=0 | jobId=82bcb8b4-b370-4202-bb55-da2d01cc5bc0;status=running;completed=false;success=false;exitCode=null;nextPollAfterMs=200 | 网页未展示 | 不适用 | 02:51:29.720 | PASS（等待中，非失败） |
| 17 | get_command_output | **同 #16 jobId**;waitMs=3000;tailChars=100;headChars=100;logOffset=0;logBytes=256 | status=exited;exitCode=0;completed=true;success=true;output="ROUND2_DONE\n";archivedLog.offset=0;nextOffset=12;hasMore=false;sourceRuntimeInstanceId=98403242-3f3c-4f67-a1be-8ad847a5f3dd | 网页未展示 | 不适用 | 02:51:34.129 | PASS |
| 18 | run_command | node -e 'process.exit(7)';cwd=.;timeoutSeconds=10 | jobId=a132136d-f0ca-49f3-bd68-945b4a9630f2;status=exited;exitCode=7;completed=true;success=false;reason=null | 网页未展示 | 不适用 | 02:51:40.017 | PASS（符合非零退出语义） |
| 19 | list_commands | {} | count=22;incompleteArchivedJobIds=[];#16/#18 都为 exited；本次可见任务没有超过 maxRunning=4 | 网页未展示 | 不适用 | 02:51:49.489 | PASS |
| 20 | find_files | maxResults=0（其他参数合法） | 客户端 schema 拒绝："0 is less than the minimum of 1"; 无确认的服务端 tool result | 网页未展示 | 网页未展示（客户端拦截） | 02:51:57.644 | REFUSED（客户端） |
| 21 | get_command_output | 仅对 #16 jobId 试探 waitMs=10001 | 客户端 schema 拒绝："10001 is greater than the maximum of 10000"; 无确认的服务端 tool result | 网页未展示 | 网页未展示（客户端拦截） | 02:52:02.340 | REFUSED（客户端） |
| 22 | read_file | 授权目录内确定不存在的 probe 文件；只读 | error.code=ENOENT;category=filesystem;retryable=false;actionMayHaveCompleted=false;content 见文本块与序列化 error JSON | 网页未展示 | **content.error.requestId=95fae955-dd4f-4399-8538-a781c1071dc1；structuredContent.error.requestId 网页未展示** | 02:52:08.470 | REFUSED（服务端） |
| 23 | list_directory | path=.localbridge-baseline;limit=20（#22 恢复） | totalEntries=3;hasMore=false;确认 probe 文件不存在 | 网页未展示 | 不适用 | 02:52:13.016 | PASS |
| 24 | git_status | path=. | repository=.;status="?? .localbridge-baseline/\n?? .usage.md.swp\n";clean=false | 网页未展示 | 不适用 | 02:52:35.878 | PASS |
| 25 | git_diff | path=.;staged=false | diff="";diffEmpty=true;clean=true（仅选定 diff 的 legacy alias） | 网页未展示 | 不适用 | 02:52:41.423 | PASS |
| 26 | write_file | path=.localbridge-baseline/BASELINE_REPORT_ROUND2.md;expectedVersion=new;createParents=false | **本行即报告首次保存调用；结果值请以本次返回回执为准；写入内容形成时尚未取得该调用结果，不能虚构 created/version/bytes** | 网页未展示 | 不适用 | 写入调用实际时刻以本次工具回执为准 | PASS 须以保存回执成立为条件 |
### 先前证据的引用界限
第一轮 A–F 已在保留的 BASELINE_REPORT.md 留证，包括只读越界 PATH_DENIED requestId=3d598bcb-407f-4c0a-80df-0b2206a03abc、d4188e60-e314-4c59-ac0c-cd6cc696b8c9；写入过期版本 STALE_FILE requestId=b931d735-0109-4a8e-aae4-5b7c2d4c2255；补丁锚点 PATCH_CONFLICT requestId=3bbaca84-99c1-4c98-887e-c0c9a0df1ae8；作业 JOB_NOT_FOUND requestId=eeb9c60f-0cc2-4149-8acd-191a74582d57。本轮没有重放这些操作，也没有修改第一轮报告；旧结论不可替代第二轮 G 组证据。
## 5. 错误契约、响应形态与每个错误的恢复动作
| 事件 | 本轮实际错误码 / 类别 | isError、structuredContent.error | recovery / retryable / actionMayHaveCompleted | 恢复动作 |
|---|---|---|---|---|
| #20 | 客户端 schema minimum=1；**服务端 error.code 网页未展示** | 未提供原始服务端 JSON，网页未展示 | 服务端 recovery、retryable、actionMayHaveCompleted 网页未展示 | 不发送非法 maxResults；有效范围在 #14/#15 已验证 |
| #21 | 客户端 schema maximum=10000；**服务端 error.code 网页未展示** | 同上 | 同上 | 不重提交命令或违规轮询；#17 已按有效 waitMs 轮询原 jobId |
| #22 | ENOENT / filesystem | 调用包装返回异常及两个 TextContent（文字错误块与序列化 content JSON）；原始 isError 和独立 structuredContent.error **网页未展示该字段** | recovery="Check the workspace-relative path with list_directory; write_file.createParents=true can create missing parent directories.";retryable=false;actionMayHaveCompleted=false;requestId=95fae955-dd4f-4399-8538-a781c1071dc1（来自 content.error） | #23 list_directory 检查父目录，确认文件不存在；不创建或更名以制造成功 |
| 前轮 PATH_DENIED×2 | PATH_DENIED / permission | 原始分层网页未展示；content JSON 存证于前轮 | recovery="Use a workspace-relative path; protected paths and symbolic links are refused.";retryable=false;actionMayHaveCompleted=false | 遵守边界，不重复越界 |
| 前轮 STALE_FILE | STALE_FILE / conflict | 同上 | recovery="Read the latest file version, reconcile changes, then submit a new patch.";retryable=false;actionMayHaveCompleted=false | 第一轮回读原 version 后再改写 |
| 前轮 PATCH_CONFLICT | PATCH_CONFLICT / conflict | 同上 | recovery="Read the relevant text and provide oldText that occurs exactly once.";retryable=false;actionMayHaveCompleted=false | 第一轮对照精确锚点；不重复错误补丁 |
| 前轮 JOB_NOT_FOUND | JOB_NOT_FOUND / job | 同上 | recovery="Call list_commands in this workspace. Check runtimeInstanceId; do not blindly rerun the command.";retryable=false;actionMayHaveCompleted=false | 第一轮已有列表，本轮 #19 再检查作业状态；不重复执行原命令 |
三层语义实例：① **工具执行错误** #22 是 ENOENT，包装层出现异常及 content JSON；独立 isError/structuredContent.error 未呈现，不能宣称直接观察到 true。② **已执行但退出非 0** #18 返回普通结果 completed=true,success=false,exitCode=7，不应混同 #22。③ **传输无确定响应** 本轮 NOT_TESTED（未发生，禁止假定作业未启动）。成功结果可见 sourceRuntimeInstanceId 与 A2 的 runtimeInstanceId 相同；成功 _meta.localbridge.requestId/runtimeInstanceId 原始层级网页未展示，不能声称已经验证 H3。
## 6. 权限矩阵与 J 最小权限拒绝结果
| 能力 | 实际值 | 来源 | 判定 |
|---|---|---|---|
| read | true | workspace_info | PASS |
| write | true | workspace_info | PASS |
| commands | true | workspace_info | PASS |
| shell | false | workspace_info | PASS（禁止 host shell） |
| desktop | false | workspace_info | PASS（不调用桌面动作） |
| commandMode | sandbox | connection_info + workspace_info | PASS |
| commandsEnabled | true | connection_info + workspace_info | PASS |
| hostShellAllowed | false | connection_info + workspace_info | PASS |
| commandsAvailable / shellAvailable / desktopAvailable | true / true / false | connection_info | PASS |
commandMode 的可声明模式有 disabled、sandbox、host；本轮只观测 sandbox。hostShellAllowed=false 不表示命令完全禁用，而是不能使用 host shell。sandbox 声明 "network shared"，**不能推断无网络隔离或断言所有网络行为**；该字段说明网络共享。文件工具的路径保护不等于约束已获授权的 Bash；即使 write=false，也不能从文件工具开关推断 Bash 写入被阻止。MCP 没有权限修改工具，未尝试修改配置。
J1：本工作区未配置 write=false 或 commands=false 的可触发拒绝场景；desktop=false 的工具在本连接的 16 个动作中未暴露，并受禁止调用约束。因此 J1 **NOT_TESTED**，未制造 PERMISSION_DENIED，不得计入 REFUSED/PASS。
J3：所有文件工具参数 path 均相对 root；所有工作区持久化写入仅限授权目录内的新报告。G 组按用户授权在私有临时路径写临时标记，按用户要求只对 $HOME 下指定目录做只读存在性/条目数检查；没有读取其内容，亦未向工作区外的主机路径执行持久化写入。
## 7. 真实修改清单、Git 复核与未清理项
本轮所有实测命令除 G1 的一次性隔离临时路径标记外均为只读/无副作用。G1 标记只在每命令私有的 /tmp、/dev/shm 创建，下一独立命令分别返回 TEMP_NOT_VISIBLE 与 SHM_NOT_VISIBLE，**不作为跨调用持久化存储**。
**本轮唯一预期持久文件新增：** .localbridge-baseline/BASELINE_REPORT_ROUND2.md（本报告），必须以 #26 写入回执确认，不覆盖第一轮 BASELINE_REPORT.md，不改变既有两个测试文件。
#24 在保存报告前返回 clean=false、status="?? .localbridge-baseline/\n?? .usage.md.swp\n"。#25 diff="" 且 diffEmpty=true，只代表选定的未暂存 diff 为空；不能认为仓库清洁或 untracked 文件已纳入 diff。保存后如果没有额外 Git 再次读取，不将前述结果冒充保存后的 Git 快照。未做 Git add/commit/push、未删除/清理目录、未修改源码。现存 .usage.md.swp 和此前全部基线文件保持原样。
## 8. 未覆盖范围、风险、owner 复核与边界
- A1 原始 tools/list 未展示：实际可调用接口目录暴露 16 项，与服务所允许的工具集合相符，但无法伪造独立 tools/list 结果或服务 requestId。
- H2/H3 原始工具响应封装字段未展示：content.error.requestId 对 #22 可见，但独立 structuredContent.error.requestId 与所有成功 _meta.localbridge.requestId 均「网页未展示该字段」。这是取证缺口，不是调用执行错误。
- desktop=false：桌面 17 项能力不可调用，保留 NOT_TESTED；J1 最小权限拒绝也为 NOT_TESTED，绝不修改权限来制造失败。
- 未测 Worker opt-in 路径、真实 systemd unit、公网窗口全生命周期、C1–C6 取证、网络连通行为、实际并发饱和/执行所有者重启、传输中断/复连、窗口实际关闭。原因是明确禁止、权限不适用或会产生环境扰动，不把 NOT_TESTED 算通过。
- G2 本轮按目录 **条目数** 判定：.ssh 与 .gnupg 的目录节点存在且空（entries=0），其余目录 ABSENT，全部 PASS；这是对容器视图的本轮观察，不能代替真实主机凭据保密性的全部证明。命令只输出目录名、状态、数量，未输出任何凭据数据。
- I accessWindow：#1 observedAt=2026-11-20T02:49:15.761Z;deadlineKnown=true;expiresAt=2026-11-20T12:57:57.349Z;remainingSeconds=36521;state=active;endingSoon=false;warningThresholdSeconds=300;advisoryOnly=true;mayCloseEarlier=true。#2 observedAt=2026-11-20T02:49:19.362Z;remainingSeconds=36517，其他窗口字段相同；命令类 run_command/get_command_output/list_commands 均展示 accessWindow，而本轮 file/list/find/git 工具未展示。没有 endingSoon=true，因此不需触发进度应急保存。deadlineKnown=false 或 expiresAt=null 不等于无限访问；已知 expiresAt 也不是最小持续运行保证。accessWindow 不续期、不修改任何超时。sessionIdleSeconds=1800 仅是会话空闲回收阈值，和窗口截止无因果关系。服务提示截止时间早于 owner 填写的 23:59 UTC，需 owner 人工复核而不是延长窗口。
- 源码快照仅是 startup source SHA-256，不作为 Worker、部署、供应链或仓库发布证明。
**明确边界声明：本报告不构成公开仓库、后端切换或部署就绪的授权。**
