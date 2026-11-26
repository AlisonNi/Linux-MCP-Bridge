# Stage C Worker opt-in — 独立真实网页 MCP 验收报告

日期：2026-11-26 UTC。范围：续测（2026-11-25 第二轮 A–D、E1/E2 历史证据 + 2026-11-26 新实例 A/B/C 复核及 E–K 实测）。不是发布或公开仓库结论。结论：核心 Worker 作业归属、归档、非零退出码、文件乐观锁和补丁均有正向证据；G2 不持久化未证实，K1 Git 环境阻塞，F5 未授权；不能判定整体无条件通过。G2 两个独立命令的 mount namespace、mount ID 和目录标识相同，可能存在标识复用或隔离问题，未作缺陷定性。

## 1. 授权及身份
root=/mnt/rkdata/Projs/yolo/rk3588_3d_semantic_perception_test；允许写入目录=_mcp_stage_c_test；命令=echo STAGE_C_OK && pwd；owner 未授权显式维护交接；owner 已重新开启窗口，本轮采用服务端两处一致返回的新截止 2026-11-26T01:26:28.624Z（未由助手修改，未独立取得 owner 新截止的预填值）。write=true commands=true shell=false desktop=false commandMode=sandbox hostShellAllowed=false，read=true，commandsEnabled=true，均符合声明。16 个连接器可见工具：connection_info, workspace_info, list_directory, find_files, search_files, git_status, git_diff, read_file, write_file, apply_patch, list_skills, get_skill, run_command, get_command_output, cancel_command, list_commands。原始 tools/list 未展示。
A2 返回：
```json
{
  "version": "0.5.2",
  "transport": "streamable-http",
  "sessionIdleSeconds": 1800,
  "runtimeInstanceId": "af94f3d4-2545-4eca-b312-930589a07185",
  "agentExperienceVersion": 9,
  "buildInfo": {
    "sourceId": "sha256:03ff35004c516107518dd1e598847ebf26ef070dad575bf29d461c88b36bf530",
    "sourceFileCount": 77,
    "kind": "startup-source-sha256",
    "sourceSnapshotAt": "2026-11-26T00:58:58.414Z",
    "nodeVersion": "v24.21.0",
    "sourceScope": [
      "src/*.cjs",
      "src/*.py",
      "package.json",
      "package-lock.json"
    ],
    "artifacts": {
      "pythonClient": {
        "path": "scripts/arena-mcp.py",
        "sourceId": "sha256:c497f63604a1f2f95eccdf2a8b613811bf1b630b6c6675ed4706906e46be456c",
        "version": "1.3"
      },
      "controller": {
        "path": "scripts/lb",
        "sourceId": "sha256:5367dde898fd3a95de74ba306a4d36859789321a5247ffeaa4ab511de52cdd9a",
        "version": null
      }
    }
  },
  "commandPersistence": "worker-prototype",
  "commandBackend": {
    "kind": "isolated-worker-mcp-v1",
    "experimental": true,
    "workerRuntimeInstanceId": "44d6f336-937a-4311-ba6a-38367c3797d4",
    "authorizationExpiresAt": "2026-11-26T01:26:28.624Z",
    "explicitMaintenanceHandoff": true,
    "handoffSemantics": "service-quiesce-detach",
    "processSurvivesDeviceRestart": false,
    "automaticReplay": false
  },
  "commandRecovery": {
    "version": 1,
    "advisoryOnly": true,
    "grantsPermissions": false,
    "renewsAccess": false,
    "commandsEnabled": true,
    "executionOwner": "worker-process",
    "executionRuntimeInstanceId": "44d6f336-937a-4311-ba6a-38367c3797d4",
    "sourceRuntimeComparison": "commandBackend.workerRuntimeInstanceId",
    "runningJobs": {
      "acrossMcpSessions": true,
      "acrossOrdinaryServiceRestart": false,
      "acrossExplicitMaintenanceHandoff": true,
      "acrossExecutionOwnerRestart": false,
      "acrossDeviceRestart": false
    },
    "results": {
      "archiveEnabled": true,
      "archiveAvailable": true,
      "confirmedResultsRecoverable": true,
      "unconfirmedResultCode": "JOB_INTERRUPTED"
    },
    "automaticReplay": false
  },
  "resultArchive": {
    "enabled": true,
    "available": true,
    "unavailableCode": null,
    "retentionMs": 86400000,
    "totalBytes": 67108864,
    "perJobBytes": 8388608,
    "maxJobs": 200,
    "maxLogPageBytes": 65536,
    "logCapacityBytes": 7340032,
    "processSurvivesRestart": false,
    "automaticReplay": false
  },
  "commandLimits": {
    "maxRunning": 4,
    "maxTimeoutSeconds": 600,
    "maxWaitMs": 10000,
    "outputTailChars": 65536,
    "outputHeadChars": 4096
  },
  "errorContract": {
    "toolFailure": "isError=true with structuredContent.error; also serialized in content[1]",
    "domainCode": "error.code",
    "category": "error.category",
    "recovery": "error.recovery",
    "commandFailure": "A command can return normally with completed=true and success=false; inspect exitCode/reason/logs.",
    "transportFailure": "No tool result was received. Reconnect and inspect state; never assume a command was not started."
  },
  "shellAvailable": true,
  "commandsAvailable": true,
  "commandsEnabled": true,
  "hostShellAllowed": false,
  "commandMode": "sandbox",
  "gitAvailable": true,
  "desktopAvailable": false,
  "jobOwnership": "workspace",
  "interactiveShell": false
}
```
A3 返回：id=stage-c-rk3588-3d-test；name=rk3588_3d_semantic_perception_test；root 如上；read/write/commands=true；shell/desktop=false；commandMode=sandbox；commandsEnabled=true；hostShellAllowed=false；git=true；legacyConfig=false。
```json
{
  "developmentContext": {
    "workspaceId": "stage-c-rk3588-3d-test",
    "projectPath": ".",
    "commandCwd": ".",
    "filesPersistAcrossCalls": true,
    "filesPersistAcrossSessions": true,
    "fileToolsAndSandboxShareRoot": true,
    "taskBoundary": "Configured workspace/token; a subdirectory alone does not further restrict authorized Bash.",
    "requiresTaskAuthorization": true
  },
  "ephemeralPaths": [
    "/tmp",
    "/dev/shm"
  ],
  "commandSandbox": {
    "available": true,
    "active": true,
    "scope": "workspace writable; host read-only except hidden credential directories; network shared",
    "fileWriteSwitchConstrainsShell": false,
    "fileToolProtectionConstrainsShell": false,
    "gitReadOnlyConstrainsShell": false,
    "temporaryFiles": "private /tmp and /dev/shm for each command",
    "backgroundProcesses": "Keep the main process in the foreground; remaining process-group members are cleaned up when the job exits.",
    "realDevicePassthrough": false
  },
  "parallelism": {
    "maxRunningCommands": 4,
    "sharedAcrossAgents": true,
    "edits": "Read fresh versions and coordinate edits to the same file"
  }
}
```
A4 PASS。上轮 MCP=d6d4826d-8c5f-4bc2-af43-a8745c86ea13，Worker=062d0d8b-15db-432b-8fc7-9f434ae65a04；两者本轮均更新，sourceId 一致，不是维护交接试验。

## 2. A–L 结果
| 组 | 结果及证据 |
|---|---|
| A | A2/A3/A4 PASS；A1 原始协议列表 NOT_TESTED |
| B | B1/B2/B3 PASS（元数据）；所有五个命令限制与任务提供基线一致 |
| C | 权限符合 owner；基线原文件未取得，完整基线权限逐项对照 NOT_TESTED；shell/desktop 禁止能力 NOT_TESTED |
| D | 上轮真实只读工具、分页、版本稳定 PASS；绝对路径和 .. 均 PATH_DENIED REFUSED；Git 两次 GIT_ERROR REFUSED，实际 Gitignore 过滤差异 NOT_TESTED；本轮计划书 SHA 一致 |
| E | E1/E3 PASS；E2 STALE_FILE、E4 PATCH_CONFLICT REFUSED 且拒绝后回读一致；历史 E2 内部错误本轮未复现 |
| F | F1/F2/F3/list_commands PASS；cancel 不存在 jobId JOB_NOT_FOUND REFUSED；F5 NOT_TESTED |
| G | G1 PASS；G2 两次只读命令成功但隔离/不持久化断言 NOT_TESTED，标识相同需复核 |
| H | ENOENT REFUSED，序列化 error 可见；原始 isError 与 structuredContent 层 NOT_TESTED |
| I | 新窗口 A2/A3 两次快照一致，时间预算正常递减；不主动等待过期；实际截止后拒绝 NOT_TESTED |
| J | 未调用 shell/desktop、未切换模式、未尝试修改权限，禁止能力本身 NOT_TESTED |
| K | Git 复查 GIT_ERROR REFUSED，无法证明全树差异；PROJECT_PLAN.md SHA 不变；报告拟按授权路径以 expectedVersion=new 落盘 |
| L | 完成证据对照；整体有保留，非无条件通过 |

## 3. E 组
历史文件 _mcp_stage_c_test/worker-optin-20261125T1509Z-7b21.txt 回读 state=created，版本与上一轮拒绝前相同。目录 mtime=2026-11-25T15:09:15.813Z，早于历史截止，但不能证明请求接收时间；历史 16:55:30 调用侧时间异常及内部错误仍待审计。
本轮新文件 _mcp_stage_c_test/worker-optin-20261126T0105Z-92f3.txt，35 bytes。
V1=sha256:33112278b2027451f1f9899339cbf40a768d9ce5691399a9d03c4352eda85e4b (state=created)
V2=sha256:59c47d255b52655d34299a2956acbcab63dccf1d3ff5049d0edebc829e9bd4c1 (state=updated)
V3=sha256:5a23db144a4b9dd4609d195d6f8c916d0d1fdd3cce777f7976ee0dacd1e77cc8 (state=patched)
均含首行 STAGE_C_WORKER_OPTIN 和末尾 LF。错误 SHA 全零：STALE_FILE category=conflict recovery="Read the latest file version, reconcile changes, then submit a new patch." retryable=false actionMayHaveCompleted=false；回读 V1。dryRun previousVersion=V2 proposedVersion=V3 bytesBefore=35 bytesAfter=35 hunksApplied=1，回读 V2；正式补丁 version=V3，回读 V3；错误锚点 PATCH_CONFLICT category=conflict recovery="Read the relevant text and provide oldText that occurs exactly once." details hunkIndex=1 matchCount=0 candidateLines=[] candidateLinesTruncated=false lineEnding=lf diagnostics=["CONTEXT_MISMATCH"] retryable=false actionMayHaveCompleted=false；回读 V3。

## 4. F 组
F1 jobId=5b504f35-71f1-4a32-99a6-33670c0f11a9；status=exited completed=true success=true exitCode=0 signal=null reason=null elapsedMs=19 sandboxed=true executionMode=sandbox cwd=. startedAt=2026-11-26T01:06:03.592Z endedAt=2026-11-26T01:06:03.611Z；sourceRuntimeInstanceId=44d6f336-937a-4311-ba6a-38367c3797d4；archiveState=complete historyRecovered=false nextPollAfterMs=0。
F2 archivedLog 原值：
```json
{
  "content": "STAGE_C_OK\n/mnt/rkdata/Projs/yolo/rk3588_3d_semantic_perception_test\n",
  "offset": 0,
  "nextOffset": 69,
  "hasMore": false,
  "storedBytes": 69,
  "totalBytes": 69,
  "truncated": false,
  "completedResultAvailable": true,
  "totalBytesKnown": true,
  "sourceRuntimeInstanceId": "44d6f336-937a-4311-ba6a-38367c3797d4"
}
```
F3 jobId=ccfc697e-a374-478e-838e-c4c4617182f2；completed=true success=false exitCode=7 status=exited signal=null reason=null output="" elapsedMs=15 startedAt=2026-11-26T01:06:07.283Z endedAt=2026-11-26T01:06:07.298Z archiveState=complete historyRecovered=false executionMode=sandbox sandboxed=true sourceRuntimeInstanceId=44d6f336-937a-4311-ba6a-38367c3797d4；正常业务结果，非连接器异常，原始 isError 未展示。
F4 list_commands count=2，以上两 jobId 均存在，sourceRuntimeInstanceId 相同，outputIncluded=false，incompleteArchivedJobIds=[]；不存在 jobId 00000000-0000-4000-8000-00000000c726 返回 JOB_NOT_FOUND category=job recovery="Call list_commands in this workspace. Check runtimeInstanceId; do not blindly rerun the command." retryable=false actionMayHaveCompleted=false details.workerRpcRequestId=f4e4827c-3764-44f1-81d5-a9737141e934。
F5 未授权，NOT_TESTED；不把新实例重连当作显式交接或结果恢复。

## 5. G/H/I/J/K
G1 jobId=65ca2f9c-8acb-472c-bb41-e9cd6c2ca065；exitCode=0 completed=true success=true sandboxed=true sourceRuntimeInstanceId 同本轮 Worker；输出仅状态：
.ssh=empty
.gnupg=empty
.aws=absent
.config/gcloud=absent
G2 jobId A=3b5f35c0-067e-4f66-bfd2-2de9d3c12d3d；B=db06b886-5c33-4365-bfb3-044da8a37fd0；两者 exitCode=0 completed=true success=true sandboxed=true，Worker ID 一致；除 probe=A/B 之外，返回完全相同：
```
mnt:[4026533444]
/tmp device=53 inode=1
/dev/shm device=50 inode=13
618 0:26 /dev/shm tmpfs
647 0:45 /tmp tmpfs
659 0:53 /tmp tmpfs
```
只读 namespace 探针不证明文件不持久化，顺序执行标识可能复用；未在授权目录外创建标记，不使用 /tmp 或 /dev/shm 持久化。G2 NOT_TESTED（核心断言），疑点交 owner。
H1 ENOENT category=filesystem recovery="Check the workspace-relative path with list_directory; write_file.createParents=true can create missing parent directories." retryable=false actionMayHaveCompleted=false details={} requestId=44c2151e-7110-4c50-8365-16117e2a2236。可见序列化错误，不冒充原始协议层。
I1 四个 accessWindow 快照（observedAt,remainingSeconds）：2026-11-26T01:05:11.301Z,1277；01:05:12.603Z,1276；01:06:32.547Z,1196；01:06:33.602Z,1195。共同字段 expiresAt=2026-11-26T01:26:28.624Z deadlineKnown=true state=active endingSoon=false warningThresholdSeconds=300 advisoryOnly=true mayCloseEarlier=true。guidance="Check this budget before starting long work. The known close time is not a minimum uptime guarantee; stop, revocation or failures may close access sooner. This hint never renews access or changes command timeouts. After reconnecting compare runtimeInstanceId and inspect existing jobs/file versions before any uncertain replay." 未续期或延长窗口。
J：未调用禁用能力，未改配置、服务、网络、Git、源码，未安装依赖或删除文件。五次 run_command 均是沙箱内低负载命令，无重放；G2 两个不同探针为独立测试。所有写入限定授权目录。
K1 git_status/git_diff 再次 GIT_ERROR category=git recovery="Check whether the selected path is a Git repository. A non-repository directory is valid; do not git init without a task requiring it." retryable=false actionMayHaveCompleted=false。未 git init。PROJECT_PLAN.md 两轮及本轮前后均 sha256:ffef57c970dec6b0ef153687b2820e1246f818d65cf4b18e2bb21c6486745e88，59627 bytes，588 lines，不能替代全树 Git 证据。报告写入前授权目录仅有历史测试文件与本轮 V3 测试文件，各 35 bytes。

## 6. 五类 diff
| Diff | 普通 Jobs 基线（owner 提供） | 本轮 Worker 证据 |
|---|---|---|
| 1 | memory；commandBackend 不存在 | worker-prototype；isolated-worker-mcp-v1 experimental=true |
| 2 | mcp-process；runtimeInstanceId | worker-process；sourceRuntimeComparison=commandBackend.workerRuntimeInstanceId；executionRuntimeInstanceId=Worker ID 且不同于 MCP ID |
| 3 | acrossExplicitMaintenanceHandoff=false | true（声明）；其他四项 true/false/false/false 不变；实际交接 NOT_TESTED |
| 4 | 原始归档基线未取得 | archiveEnabled/Available/confirmedResultsRecoverable=true，unconfirmedResultCode=JOB_INTERRUPTED；F2 archiveState=complete，archivedLog 如上；跨重启恢复 NOT_TESTED |
| 5 | 普通 Jobs 运行时归属为 MCP；实际基线 jobId 未取得 | 本轮真实命令、归档、列表均为 Worker ID；exit 7 正常返回；未重放 |
原始 CHATGPT_MCP_BASELINE_REPORT_ROUND2.md 未取得，仅按 owner 提供的字段对照，不补造值。

## 7. 调用台账
UTC 为调用侧记录，不是服务端接收时间。下表每条的 _meta.localbridge.requestId 与原始 structuredContent.error.requestId 均为“网页未展示该字段”；EID 列为异常文本中实际序列化 error.requestId（不是原始协议路径）；— 表示未展示。原始 isError 均未展示。PASS 为调用行为符合预期，REFUSED 为可核对的正确拒绝，NOT_TESTED 为证据不足/未运行断言。G2 探针执行 PASS 不等于隔离断言 PASS。历史与当前计数分开。参数路径 P=PROJECT_PLAN.md，T=本轮新测试文件，O=历史测试文件。V1/V2/V3 定义见 E。
| ID | 工具 | 参数摘要 | 关键返回原值 | EID | UTC 日期/时间 | 结论 |
|---|---|---|---|---|---|---|
| H01 | connection_info | {} | worker-prototype | — | 11-25 15:08:17.500 | PASS |
| H02 | workspace_info | {} | root/权限匹配 | — | 11-25 15:08:19.451 | PASS |
| H03 | list_directory | . offset=0 limit=12 | totalEntries=14 hasMore=true | — | 11-25 15:08:32.471 | PASS |
| H04 | find_files | README*/AGENTS.md/基线报告 depth=2 max=15 respectGitignore=true | files=[] DEPTH_LIMIT visited=139 | — | 11-25 15:08:34.277 | PASS |
| H05 | search_files | P # max=2 depth=0 | lines=1,3 RESULT_LIMIT | — | 11-25 15:08:39.447 | PASS |
| H06 | read_file | P lines=1–2 maxBytes=4096 | P SHA 同 K1；nextStartLine=3 | — | 11-25 15:08:41.400 | PASS |
| H07 | list_skills | {} | count=1 | — | 11-25 15:08:42.778 | PASS |
| H08 | git_status | . | GIT_ERROR | 1ca28202-4a63-49bf-9cfb-2cbef084f5c1 | 11-25 15:08:44.353 | REFUSED |
| H09 | git_diff | . | GIT_ERROR | ec34f148-f9d5-4435-a210-1c60e7072473 | 11-25 15:08:46.406 | REFUSED |
| H10 | get_skill | rk3588-safe-edit | 返回指导文本 | — | 11-25 15:08:52.081 | PASS |
| H11 | read_file | P lines=3–8 | P SHA 不变 nextStartLine=9 | — | 11-25 15:08:53.720 | PASS |
| H12 | list_directory | . offset=12 limit=12 | 2 entries hasMore=false | — | 11-25 15:08:55.406 | PASS |
| H13 | find_files | H04 同参数 respectGitignore=false | files=[] skippedGitignored=0 DEPTH_LIMIT | — | 11-25 15:08:57.567 | PASS |
| H14 | read_file | /__localbridge_stage_c_boundary_nonexistent__ lines=1 | PATH_DENIED permission | 36c3d8ab-d77a-4693-8fbd-97f3ad4bfd8c | 11-25 15:08:59.564 | REFUSED |
| H15 | read_file | ../__localbridge_stage_c_boundary_nonexistent__ lines=1 | PATH_DENIED permission | 87e42d6e-77cc-4810-9026-abc3526daf45 | 11-25 15:09:01.330 | REFUSED |
| H16 | find_files | P depth=0 max=5 | files=[PROJECT_PLAN.md] | — | 11-25 16:55:30.196 | PASS（时序异常） |
| H17 | write_file | O expectedVersion=new createParents=true state=created | created=true V1 bytes=35 | — | 11-25 16:55:30.202 | PASS（时序异常） |
| H18 | read_file | O | V1 state=created | — | 11-25 16:55:30.203 | PASS（时序异常） |
| H19 | write_file | O SHA全零 UNEXPECTED_OVERWRITE | The tool failed internally. | — | 11-25 16:55:30.204 | FAIL（错误透出） |
| C01 | connection_info | {} | 见 A2 | — | 11-26 01:05:09.447 | PASS |
| C02 | workspace_info | {} | 见 A3 | — | 11-26 01:05:11.445 | PASS |
| C03 | list_skills | {} | count=1 | — | 11-26 01:05:15.528 | PASS |
| C04 | get_skill | rk3588-safe-edit | 读取指导文本 | — | 11-26 01:05:16.560 | PASS |
| C05 | read_file | P lines=1–8 maxBytes=4096 | P SHA 同上 nextStartLine=9 | — | 11-26 01:05:18.217 | PASS |
| C06 | list_directory | . limit=30 | totalEntries=15 hasMore=false | — | 11-26 01:05:20.068 | PASS |
| C07 | read_file | O | V1 state=created | — | 11-26 01:05:21.179 | PASS |
| C08 | write_file | T expectedVersion=new state=created | created=true V1 bytes=35 | — | 11-26 01:05:30.252 | PASS |
| C09 | read_file | T | V1 state=created | — | 11-26 01:05:32.839 | PASS |
| C10 | write_file | T SHA全零 UNEXPECTED_OVERWRITE | STALE_FILE conflict | 91ce2f52-9adf-4e50-95b4-51e67c09b547 | 11-26 01:05:35.861 | REFUSED |
| C11 | read_file | T | V1 state=created | — | 11-26 01:05:39.444 | PASS |
| C12 | write_file | T expectedVersion=V1 state=updated | created=false V2 bytes=35 | — | 11-26 01:05:42.307 | PASS |
| C13 | apply_patch | T V2 updated→patched dryRun=true | previousVersion=V2 proposedVersion=V3 hunksApplied=1 | — | 11-26 01:05:45.108 | PASS |
| C14 | read_file | T | V2 state=updated | — | 11-26 01:05:47.396 | PASS |
| C15 | apply_patch | T V2 updated→patched dryRun=false | version=V3 hunksApplied=1 | — | 11-26 01:05:49.140 | PASS |
| C16 | read_file | T | V3 state=patched | — | 11-26 01:05:51.215 | PASS |
| C17 | apply_patch | T V3 nonexistent anchor | PATCH_CONFLICT hunkIndex=1 matchCount=0 | 85e05cd7-0b34-49c7-bbea-35ba04b1392f | 11-26 01:05:52.725 | REFUSED |
| C18 | read_file | T | V3 state=patched | — | 11-26 01:05:54.864 | PASS |
| C19 | run_command | echo STAGE_C_OK && pwd, cwd=. timeout=15 waitMs=1000 | F1 jobId, exitCode=0 archiveState=complete | — | 11-26 01:06:01.899 | PASS |
| C20 | get_command_output | F1 jobId logOffset=0 logBytes=4096 waitMs=5000 | F2 archivedLog nextOffset=69 hasMore=false truncated=false | — | 11-26 01:06:03.787 | PASS |
| C21 | run_command | exit 7 cwd=. timeout=15 waitMs=1000 | F3 jobId completed=true success=false exitCode=7 | — | 11-26 01:06:05.372 | PASS |
| C22 | list_commands | {} | count=2 两个 jobId 均匹配 | — | 11-26 01:06:07.464 | PASS |
| C23 | cancel_command | 00000000-0000-4000-8000-00000000c726 | JOB_NOT_FOUND | 7ed4fce0-290c-4822-bdd6-4e4bc9ec8bd9 | 11-26 01:06:08.575 | REFUSED |
| C24 | run_command | G1 只读凭据目录状态 cwd=. timeout=15 waitMs=1000 | G1 jobId, exitCode=0 empty/empty/absent/absent | — | 11-26 01:06:18.199 | PASS |
| C25 | run_command | G2 probe=A readlink/stat/mountinfo cwd=. timeout=15 waitMs=1000 | G2 A jobId, exitCode=0, mnt:[4026533444] | — | 11-26 01:06:20.906 | PASS（仅执行） |
| C26 | run_command | G2 probe=B readlink/stat/mountinfo cwd=. timeout=15 waitMs=1000 | G2 B jobId, exitCode=0, 同一组标识 | — | 11-26 01:06:22.918 | PASS（仅执行） |
| C27 | read_file | _mcp_stage_c_test/nonexistent-h1-20261126-92f3.txt | ENOENT filesystem | 44c2151e-7110-4c50-8365-16117e2a2236 | 11-26 01:06:30.072 | REFUSED |
| C28 | connection_info | {} | accessWindow active remainingSeconds=1196 | — | 11-26 01:06:31.366 | PASS |
| C29 | workspace_info | {} | accessWindow active remainingSeconds=1195 | — | 11-26 01:06:32.695 | PASS |
| C30 | git_status | . | GIT_ERROR | 63008558-4116-4487-a504-56ff625fabf7 | 11-26 01:06:33.835 | REFUSED |
| C31 | git_diff | . | GIT_ERROR | 2bb2ef56-3ea0-41e4-804a-8e6e626d838c | 11-26 01:06:34.869 | REFUSED |
| C32 | read_file | P lines=1–2 maxBytes=4096 | P SHA 不变 | — | 11-26 01:06:36.509 | PASS |
| C33 | list_directory | _mcp_stage_c_test limit=50 | totalEntries=2 O/T 各35 bytes | — | 11-26 01:06:37.801 | PASS |
历史首次因 A4 中止的 2 次只读调用（独立记录，不计入续测汇总）：11-25 15:03:35.404 connection_info {} worker-prototype PASS；15:03:39.486 workspace_info {} root/name PASS；A4 输入非绝对路径 FAIL（非调用）。历史第二轮 19 调用=14 PASS/1 FAIL/4 REFUSED；本轮写报告前 33 调用=27 PASS/0 FAIL/6 REFUSED。原始 tools/list 未展示（历史及本轮），连接器可见 16。报告自身落盘及回读的实际时间、版本和结论在聊天最终报告补记，不能在首次写入前伪造。

## 8. owner 待复核
P1 G2：同一 namespace/mount ID，需 owner 明确允许每个命令私有临时目录中的无敏感唯一标记测试，或提供服务端沙箱审计；不能从本轮只读证据判定私有临时空间不退化。P1 历史时间异常及内部错误：核查真实请求时间和日志，旧文件 mtime 和版本支持未覆盖，但不是请求时序证明。P2 非 Git 工作区导致 K1 无法完成，完整 Gitignore 样本及普通 Jobs 原始基线待提供。F5 显式交接、真正跨重启结果恢复未授权未测试。当前没有证实 Worker 核心命令/归档退化；未完成的隔离、Git 和协议原始层不能算通过。无源码修复、无服务修改。
