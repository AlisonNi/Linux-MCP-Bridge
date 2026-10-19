#!/usr/bin/env python3
"""MCP JSON/HTTP client for an Agent Bash sandbox. Python standard library only.
Connection credentials are read from a private file/stdin, never command arguments.
Each invocation closes its session; remote jobs remain workspace-scoped.
"""
import argparse
import getpass
import html
import json
import os
import re
import socket
import stat
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

PROTOCOL = "2025-03-26"
CLIENT_VERSION = "1.3"
MAX_RESPONSE = 2 * 1024 * 1024
MAX_BATCH_BYTES = 5 * 1024 * 1024
MAX_BATCH_CALLS = 64
SECRETS = set()


def scrub(value):
    text = re.sub(r"(?i)/mcp/[a-f0-9]{64}", "/mcp/[REDACTED]", str(value))
    for secret in SECRETS:
        text = text.replace(secret, "[REDACTED]")
    return text


def private_directory(directory):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    info = directory.lstat()
    if not stat.S_ISDIR(info.st_mode) or directory.is_symlink():
        raise ValueError("Connection state directory must be a regular directory")
    if os.name == "posix" and ((info.st_mode & 0o077) or info.st_uid != os.getuid()):
        raise ValueError("Connection state directory must be owner-only (0700)")


def private_read(file):
    info = file.lstat()
    if not stat.S_ISREG(info.st_mode) or file.is_symlink() or info.st_size > 16384:
        raise ValueError("Connection file must be a small regular file")
    if os.name == "posix" and ((info.st_mode & 0o077) or info.st_uid != os.getuid()):
        raise ValueError("Connection file must be owner-only (0600)")
    return file.read_text(encoding="utf-8")


def endpoint(text):
    # Accept a private file containing either a bare URL or the local CLI's named line.
    matches = re.findall(r"https?://[^\s]+", text.strip())
    if len(matches) != 1:
        raise ValueError("Provide exactly one workspace MCP URL")
    url = matches[0]
    parsed = urllib.parse.urlsplit(url)
    if parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("MCP URL must not contain userinfo, query or fragment")
    if parsed.scheme != "https" and not (parsed.scheme == "http" and parsed.hostname in ("127.0.0.1", "localhost", "::1")):
        raise ValueError("Remote MCP requires HTTPS")
    if not re.fullmatch(r"/mcp/[a-f0-9]{64}", parsed.path):
        raise ValueError("Expected the workspace-scoped /mcp/token endpoint")
    SECRETS.add(url)
    SECRETS.add(parsed.path.rsplit("/", 1)[1])
    return url


def network_error(error, url):
    """Suggest checks without assuming that a transport failure cancelled an action."""
    reason = getattr(error, "reason", error)
    quick = (urllib.parse.urlsplit(url).hostname or "").endswith(".trycloudflare.com")
    if isinstance(reason, socket.gaierror):
        if reason.errno == socket.EAI_AGAIN:
            detail = "Temporary DNS lookup failure; check the client's DNS/network and retry a read-only connection check later"
        else:
            detail = "DNS lookup failed; check the client's DNS/network"
            if quick:
                detail += "; this Quick Tunnel address may be obsolete: compare with the current scripts/lb url on the device"
    elif isinstance(reason, (TimeoutError, socket.timeout)):
        detail = "MCP request timed out; check network connectivity and scripts/lb status on the device"
    else:
        detail = "MCP network connection failed; check client connectivity and scripts/lb status on the device"
    return RuntimeError(detail + "; a submitted write/command may still have run: inspect its result or list_commands before deciding whether to retry")


def batch_input(file):
    """Validate the entire bounded JSONL input before executing its first action."""
    if file:
        with file.open("rb") as source:
            raw = source.read(MAX_BATCH_BYTES + 1)
    else:
        raw = sys.stdin.buffer.read(MAX_BATCH_BYTES + 1)
    if len(raw) > MAX_BATCH_BYTES:
        raise ValueError("Batch input exceeds %s bytes" % MAX_BATCH_BYTES)
    requests = []
    for line_number, line in enumerate(raw.decode("utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except ValueError:
            raise ValueError("Batch line %s must be a JSON object with name and arguments" % line_number) from None
        if (not isinstance(item, dict) or set(item) - {"name", "arguments"}
                or not isinstance(item.get("name"), str) or not item["name"].strip()
                or len(item["name"]) > 256 or not isinstance(item.get("arguments", {}), dict)):
            raise ValueError("Batch line %s must contain a tool name and optional arguments object" % line_number)
        requests.append({"name": item["name"], "arguments": item.get("arguments", {})})
        if len(requests) > MAX_BATCH_CALLS:
            raise ValueError("Batch input exceeds %s tool calls" % MAX_BATCH_CALLS)
    if not requests:
        raise ValueError("Batch input is empty")
    return requests


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Never send a bearer path to a redirect destination.


class Client:
    def __init__(self, url):
        self.url, self.session, self.counter = url, None, 0
        self.opener = urllib.request.build_opener(NoRedirect)

    def request(self, method, params=None, notification=False):
        self.counter += 1
        body = {"jsonrpc": "2.0", "method": method, "params": params or {}}
        if not notification:
            body["id"] = self.counter
        headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream",
                   "MCP-Protocol-Version": PROTOCOL}
        if self.session:
            headers["Mcp-Session-Id"] = self.session
        req = urllib.request.Request(self.url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
        try:
            with self.opener.open(req, timeout=20) as response:
                session = response.headers.get("Mcp-Session-Id")
                if session:
                    self.session = session
                    SECRETS.add(session)
                raw = response.read(MAX_RESPONSE + 1)
        except urllib.error.HTTPError as error:
            detail = error.read(8192).decode("utf-8", errors="replace")
            if "<html" in detail.lower() or "<!doctype" in detail.lower():
                cloudflare = re.search(r"(?:errorCode[:=]|Error(?: code)?\s*)[\"\s:]*(\d{4})", detail, re.I)
                title = re.search(r"<title[^>]*>(.*?)</title>", detail, re.I | re.S)
                detail = ("Cloudflare " + cloudflare.group(1)) if cloudflare else html.unescape(title.group(1)) if title else "Gateway returned an HTML error"
            else:
                detail = detail[:300]
            hint = ""
            if detail == "Cloudflare 1033":
                hint = "; tunnel origin unavailable: check scripts/lb status and the latest scripts/lb url on the device; a new Quick Tunnel may need time to become reachable"
            raise RuntimeError("HTTP %s: %s%s; an uncertain write/command must not be blindly retried" % (error.code, scrub(detail), hint))
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            raise network_error(error, self.url) from None
        if len(raw) > MAX_RESPONSE:
            raise RuntimeError("MCP response too large; narrow or page the request")
        if notification:
            return {}
        if not raw:
            raise RuntimeError("Empty MCP response; the action's outcome is unknown")
        text = raw.decode("utf-8")
        try:
            message = json.loads(text)
        except ValueError:
            messages = []
            for event in text.replace("\r\n", "\n").split("\n\n"):
                data = "\n".join(line[5:].lstrip() for line in event.splitlines() if line.startswith("data:"))
                if data:
                    messages.append(json.loads(data))
            message = next((item for item in messages if item.get("id") == self.counter), None)
            if message is None:
                raise RuntimeError("No matching JSON-RPC result in response")
        if message.get("id") != self.counter:
            raise RuntimeError("JSON-RPC response ID mismatch")
        if "error" in message:
            raise RuntimeError("JSON-RPC error: " + scrub(json.dumps(message["error"], ensure_ascii=False)))
        if "result" not in message:
            raise RuntimeError("JSON-RPC response has no result; the action's outcome is unknown")
        return message["result"]

    def __enter__(self):
        try:
            self.request("initialize", {"protocolVersion": PROTOCOL, "capabilities": {},
                                        "clientInfo": {"name": "arena-linux-development-client", "version": CLIENT_VERSION}})
            self.request("notifications/initialized", notification=True)
        except Exception:
            self.close()
            raise
        return self

    def __exit__(self, *_args):
        self.close()

    def close(self):
        if self.session:
            try:
                req = urllib.request.Request(self.url, method="DELETE",
                    headers={"Accept": "application/json, text/event-stream", "Mcp-Session-Id": self.session,
                             "MCP-Protocol-Version": PROTOCOL})
                self.opener.open(req, timeout=3).close()
            except Exception:
                pass  # Never replay a command because session cleanup failed.
            finally:
                self.session = None

    def call(self, name, arguments=None, raw_result=False):
        result = self.request("tools/call", {"name": name, "arguments": arguments or {}})
        if result.get("isError"):
            return result, False
        if raw_result:
            return result, True
        if isinstance(result.get("structuredContent"), dict):
            return result["structuredContent"], True
        blocks = result.get("content", [])
        if len(blocks) == 1 and blocks[0].get("type") == "text":
            try:
                return json.loads(blocks[0]["text"]), True
            except ValueError:
                pass
        return result, True


def wait_for_command(client, job_id, max_wait_seconds, raw_result=False):
    """Query one existing job only. Expiry never cancels or resubmits it."""
    deadline = time.monotonic() + max_wait_seconds
    while True:
        remaining = max(0, deadline - time.monotonic())
        result, ok = client.call("get_command_output", {
            "jobId": job_id, "waitMs": min(10000, int(remaining * 1000))
        }, raw_result=True)
        if not ok:
            return result, 1
        view = result.get("structuredContent")
        if not isinstance(view, dict):
            blocks = result.get("content", [])
            if len(blocks) == 1 and blocks[0].get("type") == "text":
                try:
                    view = json.loads(blocks[0]["text"])
                except ValueError:
                    pass
        if not isinstance(view, dict) or view.get("jobId") != job_id or type(view.get("completed")) is not bool:
            raise RuntimeError("Invalid command status response; inspect list_commands before deciding whether to retry")
        output = result if raw_result else view
        if view["completed"]:
            return output, 0 if view.get("success") is True else 1
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return output, 2
        suggested = view.get("nextPollAfterMs", 200)
        if not isinstance(suggested, (int, float)) or not 0 <= suggested <= 1000:
            suggested = 200
        time.sleep(min(remaining, max(0.05, suggested / 1000)))


def bounded_wait(value):
    seconds = int(value)
    if not 0 <= seconds <= 600:
        raise argparse.ArgumentTypeError("max wait must be 0..600 seconds")
    return seconds


def diagnostic_error(result):
    """Prefer application errors over a connector's generic outer classification."""
    structured = result.get("structuredContent", {})
    error = structured.get("error", {}) if isinstance(structured, dict) else {}
    if not isinstance(error, dict):
        error = {}
    code = error.get("code")
    if not isinstance(code, str) or not re.fullmatch(r"[A-Z][A-Z0-9_]{0,79}", code):
        code = None
    meta = result.get("_meta", {}).get("localbridge", {})
    return {"isError": result.get("isError") is True, "code": code,
            "outerErrorCode": structured.get("error_code") if isinstance(structured, dict) else None,
            "requestId": error.get("requestId") or meta.get("requestId"),
            "structuredDomainError": code is not None, "retryable": error.get("retryable"),
            "actionMayHaveCompleted": error.get("actionMayHaveCompleted")}


def diagnose(url):
    """Bounded read-only probes; no command, write, cancellation or automatic replay."""
    stage = "initialize"
    try:
        with Client(url) as client:
            stage = "connection_info"
            info, ok = client.call(stage)
            if not ok:
                return {"healthy": False, "failedStage": stage, "error": diagnostic_error(info)}, 1
            stage = "workspace_info"
            workspace, ok = client.call(stage)
            if not ok:
                return {"healthy": False, "failedStage": stage, "error": diagnostic_error(workspace)}, 1
            stage = "tools/list"
            discovered = client.request(stage)
            names = [t["name"] for t in discovered.get("tools", []) if isinstance(t, dict)
                     and isinstance(t.get("name"), str) and re.fullmatch(r"[a-z_]{1,80}", t["name"])][:64]
            stage = "missing-file-probe"
            probe = {"skipped": True}
            if "read_file" in names:
                result, _ = client.call("read_file", {"path": ".localbridge-diagnostic-" + uuid.uuid4().hex + ".missing"}, raw_result=True)
                probe = diagnostic_error(result)
            jobs = {"skipped": True}
            if "list_commands" in names and workspace.get("commandsEnabled", workspace.get("commands", False)):
                stage = "list_commands"
                result, ok = client.call(stage)
                jobs = {"count": result.get("count"), "runningJobIds": [j.get("jobId") for j in result.get("jobs", []) if j.get("completed") is False]} if ok else {"error": diagnostic_error(result)}
            healthy = probe.get("code") == "ENOENT" and "error" not in jobs
            build = info.get("buildInfo", {})
            return {"healthy": healthy, "clientVersion": CLIENT_VERSION,
                    "connection": {k: info.get(k) for k in ("version", "agentExperienceVersion", "runtimeInstanceId", "commandPersistence")},
                    "sourceId": build.get("sourceId"), "referenceClientVersion": build.get("artifacts", {}).get("pythonClient", {}).get("version"),
                    "workspace": {k: workspace.get(k) for k in ("id", "write", "commandsEnabled", "hostShellAllowed", "commandMode", "pathConvention")},
                    "resultArchive": info.get("resultArchive", {"enabled": False}),
                    "tools": names, "missingFileProbe": probe, "jobs": jobs,
                    "actions": "Read-only inspection only; no command was submitted, replayed or cancelled"}, 0 if healthy else 1
    except Exception as error:
        return {"healthy": False, "clientVersion": CLIENT_VERSION, "failedStage": stage,
                "error": scrub(error), "recovery": "Check the selected endpoint and scripts/lb status; existing jobs were not modified"}, 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", action="version", version="localbridge-mcp-client " + CLIENT_VERSION)
    parser.add_argument("--state-dir", type=Path,
        default=Path(os.environ.get("XDG_STATE_HOME", str(Path.home() / ".local" / "state"))) / "localbridge-client")
    sub = parser.add_subparsers(dest="action", required=True)
    connect = sub.add_parser("connect", help="Read private MCP URL from stdin/prompt or --url-file")
    connect.add_argument("--url-file", type=Path)
    sub.add_parser("info", help="Read connection_info and workspace_info")
    sub.add_parser("tools", help="List names, descriptions and argument schemas")
    sub.add_parser("diagnose", help="Read-only identity, tool discovery, domain error and existing-job diagnostics")
    call = sub.add_parser("call", help="Call one discovered MCP tool; commands return jobId, then poll output")
    call.add_argument("name")
    call.add_argument("--raw-result", action="store_true", help="Keep the complete MCP result, including correlation _meta")
    inputs = call.add_mutually_exclusive_group()
    inputs.add_argument("--args-json", default=None)
    inputs.add_argument("--args-file", type=Path)
    batch = sub.add_parser("batch", help="Execute JSONL name/arguments requests in one session; stop at the first error")
    batch.add_argument("--file", type=Path, help="JSONL input file (default: stdin); max 64 calls / 5 MiB")
    batch.add_argument("--raw-result", action="store_true", help="Keep each complete MCP result and correlation _meta")
    wait = sub.add_parser("wait", help="Query an existing job to completion; never start, replay or cancel commands")
    wait.add_argument("job_id")
    wait.add_argument("--max-wait-seconds", type=bounded_wait, default=60, help="Polling budget 0..600 (network timeout/cleanup may take additional time)")
    wait.add_argument("--raw-result", action="store_true", help="Keep the final MCP result and correlation _meta")
    args = parser.parse_args()
    requests = batch_input(args.file) if args.action == "batch" else None
    config = args.state_dir / "connection.json"
    if args.action == "connect":
        text = private_read(args.url_file) if args.url_file else (getpass.getpass("MCP URL (hidden): ") if sys.stdin.isatty() else sys.stdin.read(16385))
        if len(text) > 16384:
            raise ValueError("Connection input too large")
        url = endpoint(text)
    else:
        url = endpoint(json.loads(private_read(config))["url"])
    if args.action == "diagnose":
        result, code = diagnose(url)
        print(scrub(json.dumps(result, ensure_ascii=False, indent=2)))
        return code
    with Client(url) as client:
        if args.action in ("connect", "info"):
            connection, ok = client.call("connection_info")
            workspace, ok2 = client.call("workspace_info")
            if not ok or not ok2:
                raise RuntimeError("Connection inspection failed: " + scrub(json.dumps([connection, workspace], ensure_ascii=False)))
            if args.action == "connect":
                private_directory(args.state_dir)
                temp = args.state_dir / ("connection.tmp-" + str(os.getpid()))
                try:
                    fd = os.open(str(temp), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                    with os.fdopen(fd, "w", encoding="utf-8") as file:
                        json.dump({"url": url}, file)
                        file.write("\n")
                    os.replace(str(temp), str(config))
                finally:
                    if temp.exists():
                        temp.unlink()
            result = {"connected": True, "connection": connection, "workspace": workspace,
                      "next": "tools, then call TOOL --args-json JSON; poll returned jobId until completed"}
        elif args.action == "tools":
            result = client.request("tools/list")
        elif args.action == "batch":
            for index, item in enumerate(requests, 1):
                try:
                    result, ok = client.call(item["name"], item["arguments"], raw_result=args.raw_result)
                    record = {"index": index, "name": item["name"], "ok": ok, "result": result}
                except Exception as error:
                    ok = False
                    record = {"index": index, "name": item["name"], "ok": False,
                              "error": scrub(error), "outcome": "unknown",
                              "recovery": "Inspect the action's result or list_commands; no later batch calls were sent and no action was retried"}
                if not ok:
                    record["batchStopped"] = True
                print(scrub(json.dumps(record, ensure_ascii=False)), flush=True)
                if not ok:
                    return 1
            return 0
        elif args.action == "wait":
            result, code = wait_for_command(client, args.job_id, args.max_wait_seconds, args.raw_result)
            print(scrub(json.dumps(result, ensure_ascii=False, indent=2)))
            if code == 2:
                print("Job still running; retain jobId and query again. No command was submitted or cancelled.", file=sys.stderr)
            return code
        else:
            raw = args.args_file.read_text(encoding="utf-8") if args.args_file else (args.args_json or "{}")
            if len(raw) > 5 * 1024 * 1024:
                raise ValueError("Tool arguments too large")
            arguments = json.loads(raw)
            if not isinstance(arguments, dict):
                raise ValueError("Tool arguments must be a JSON object")
            result, ok = client.call(args.name, arguments, raw_result=args.raw_result)
            print(scrub(json.dumps(result, ensure_ascii=False, indent=2)))
            return 0 if ok else 1
        print(scrub(json.dumps(result, ensure_ascii=False, indent=2)))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        print("MCP_CLIENT_ERROR: " + scrub(error), file=sys.stderr)
        sys.exit(1)
