"""Explicit fixture launcher. No LocalBridge, systemd or device integration."""

import fcntl
import json
import os
import select
import signal
import socket
import stat
import struct
import subprocess
import sys
import time


MAX_LINE = 4096
SOCKET = "broker.sock"


def process_start(pid):
    try:
        with open("/proc/{}/stat".format(pid), encoding="utf-8") as record:
            return record.read(4096).rsplit(")", 1)[1].split()[19]
    except (OSError, IndexError):
        return None


def read_line(fd, read, timeout):
    end = time.monotonic() + timeout
    data = bytearray()
    while len(data) <= MAX_LINE:
        remaining = end - time.monotonic()
        if remaining <= 0 or not select.select([fd], [], [], remaining)[0]:
            raise TimeoutError("IPC_TIMEOUT")
        block = read(min(1024, MAX_LINE + 1 - len(data)))
        if not block:
            raise EOFError("IPC_CLOSED")
        data.extend(block)
        if b"\n" in data:
            line, _, trailing = data.partition(b"\n")
            if trailing or len(line) > MAX_LINE:
                raise ValueError("INVALID_ARGUMENT")
            return bytes(line) + b"\n"
    raise ValueError("INVALID_ARGUMENT")


def send(connection, payload):
    try:
        connection.sendall(payload)
    except OSError:
        pass  # Response loss is reconciled by the existing request identity.


def parse_id(raw, code):
    try:
        value = int(raw, 10)
    except ValueError as error:
        raise ValueError(code) from error
    if value < 1 or value == 65534 or value > 2147483647:
        raise ValueError(code)
    return value


def parse_args(argv):
    if len(argv) < 6 or argv[1] != "--fixture-only":
        raise ValueError("FIXTURE_ONLY_REQUIRED")
    state, node, expires, mode = argv[2:6]
    options = {
        "socket_dir": None,
        "socket_mode": 0o600,
        "broker_uid": None,
        "broker_gid": None,
        "peer_uid": None,
        "peer_gid": None,
        "peer_pid": "parent",
    }
    index = 6
    while index < len(argv):
        flag = argv[index]
        if index + 1 >= len(argv):
            raise ValueError("INVALID_ARGUMENT")
        value = argv[index + 1]
        index += 2
        if flag == "--socket-dir":
            options["socket_dir"] = value
        elif flag == "--socket-mode":
            if value == "0600":
                options["socket_mode"] = 0o600
            elif value == "0660":
                options["socket_mode"] = 0o660
            else:
                raise ValueError("FIXTURE_SOCKET_INVALID")
        elif flag == "--broker-uid":
            options["broker_uid"] = parse_id(value, "FIXTURE_IDENTITY_INVALID")
        elif flag == "--broker-gid":
            options["broker_gid"] = parse_id(value, "FIXTURE_IDENTITY_INVALID")
        elif flag == "--peer-uid":
            options["peer_uid"] = parse_id(value, "FIXTURE_IDENTITY_INVALID")
        elif flag == "--peer-gid":
            options["peer_gid"] = parse_id(value, "FIXTURE_IDENTITY_INVALID")
        elif flag == "--peer-pid":
            options["peer_pid"] = None if value == "none" else parse_id(value, "FIXTURE_IDENTITY_INVALID")
        else:
            raise ValueError("INVALID_ARGUMENT")
    return state, node, expires, mode, options


def serve(server, worker, peer_uid, peer_gid, peer_pid, parent_start):
    worker_fd = worker.stdout.fileno()
    server.settimeout(0.2)
    while worker.poll() is None and (peer_pid is None or process_start(peer_pid) == parent_start):
        try:
            connection, _ = server.accept()
        except socket.timeout:
            continue
        with connection:
            connection.settimeout(1.0)
            cred_pid, cred_uid, cred_gid = struct.unpack(
                "iII", connection.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12)
            )
            if (
                cred_pid <= 1
                or cred_uid in (0, 65534)
                or cred_gid in (0, 65534)
                or cred_uid != peer_uid
                or cred_gid != peer_gid
                or (peer_pid is not None and (cred_pid != peer_pid or process_start(peer_pid) != parent_start))
            ):
                send(connection, b'{"error":"PERMISSION_DENIED"}\n')
                continue
            try:
                request = read_line(connection, connection.recv, 1.0)
            except (OSError, EOFError, ValueError):
                send(connection, b'{"error":"INVALID_ARGUMENT"}\n')
                continue
            if peer_pid is not None and process_start(peer_pid) != parent_start:
                send(connection, b'{"error":"PERMISSION_DENIED"}\n')
                continue
            # Loss of worker framing stops the transport. Never re-send a command.
            if worker.stdin.write(request) != len(request):
                raise EOFError("IPC_CLOSED")
            response = read_line(worker_fd, worker.stdout.read, 3.0)
            send(connection, response)


def stop_worker(worker):
    worker.stdin.close()
    try:
        worker.wait(timeout=4)
    except subprocess.TimeoutExpired:
        worker.kill()
        worker.wait()
    finally:
        worker.stdout.close()


def open_verified_dir(path, uid, allowed_modes):
    if not os.path.isabs(path) or os.path.realpath(path) != path:
        raise ValueError("FIXTURE_PATH_INVALID")
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        info = os.fstat(fd)
        mode = stat.S_IMODE(info.st_mode)
        if info.st_uid != uid or mode not in allowed_modes or (mode & 0o027) != 0:
            raise ValueError("FIXTURE_PATH_INVALID")
        return fd, info
    except Exception:
        os.close(fd)
        raise


def run(state, node, expires, mode, options):
    uid, gid = os.getuid(), os.getgid()
    if uid < 1 or uid == 65534 or uid != os.geteuid() or gid < 1 or gid == 65534 or gid != os.getegid():
        raise ValueError("FIXTURE_IDENTITY_INVALID")
    if options["broker_uid"] is not None and uid != options["broker_uid"]:
        raise ValueError("BROKER_UID_MISMATCH")
    if options["broker_gid"] is not None and gid != options["broker_gid"]:
        raise ValueError("BROKER_GID_MISMATCH")
    peer_uid = uid if options["peer_uid"] is None else options["peer_uid"]
    peer_gid = gid if options["peer_gid"] is None else options["peer_gid"]
    peer_pid_opt = options["peer_pid"]
    if peer_pid_opt == "parent":
        peer_pid = os.getppid()
        parent_start = process_start(peer_pid)
        if not parent_start or peer_pid <= 1:
            raise ValueError("FIXTURE_IDENTITY_INVALID")
    elif peer_pid_opt is None:
        peer_pid = None
        parent_start = None
    else:
        peer_pid = peer_pid_opt
        parent_start = process_start(peer_pid)
        if not parent_start:
            raise ValueError("FIXTURE_IDENTITY_INVALID")
    if not os.path.isabs(node):
        raise ValueError("FIXTURE_PATH_INVALID")
    socket_dir = state if options["socket_dir"] is None else options["socket_dir"]
    socket_mode = options["socket_mode"]
    separate_socket_dir = socket_dir != state
    if (peer_uid != uid or socket_mode == 0o660) and not separate_socket_dir:
        raise ValueError("FIXTURE_SOCKET_INVALID")
    os.umask(0o077)
    state_fd, state_info = open_verified_dir(state, uid, (0o700,))
    socket_fd = None
    try:
        if separate_socket_dir:
            allowed_socket_dir_modes = (0o700, 0o750) if socket_mode == 0o660 else (0o700,)
            socket_fd, socket_info = open_verified_dir(socket_dir, uid, allowed_socket_dir_modes)
            if (socket_info.st_dev, socket_info.st_ino) == (state_info.st_dev, state_info.st_ino):
                raise ValueError("FIXTURE_SOCKET_INVALID")
        else:
            socket_fd = state_fd
        try:
            fcntl.flock(state_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise ValueError("BROKER_ALREADY_RUNNING") from error
        role = os.path.join(os.path.dirname(os.path.realpath(__file__)), "hardware-fixture-role.cjs")
        os.fchdir(socket_fd)
        worker = subprocess.Popen(
            [node, role, str(state_fd), expires, mode], pass_fds=(state_fd,),
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0,
            env={"PATH": "/usr/bin:/bin", "LANG": "C"},
        )
        try:
            hello = json.loads(read_line(worker.stdout.fileno(), worker.stdout.read, 5.0))
            if hello != {"ready": True, "pid": worker.pid, "uid": uid}:
                raise ValueError("FIXTURE_ROLE_INVALID")
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as server:
                try:
                    old = os.lstat(SOCKET)
                except FileNotFoundError:
                    pass
                else:
                    if not stat.S_ISSOCK(old.st_mode) or old.st_uid != uid:
                        raise ValueError("FIXTURE_SOCKET_INVALID")
                    os.unlink(SOCKET)
                server.bind(SOCKET)
                identity = os.lstat(SOCKET)
                try:
                    os.chmod(SOCKET, socket_mode)
                    server.listen(8)
                    print(json.dumps({
                        "pid": os.getpid(),
                        "workerPid": worker.pid,
                        "uid": uid,
                        "gid": gid,
                        "peerUid": peer_uid,
                        "peerGid": peer_gid,
                        "peerPidBound": peer_pid is not None,
                        "separateSocketDir": separate_socket_dir,
                    }), flush=True)
                    serve(server, worker, peer_uid, peer_gid, peer_pid, parent_start)
                    if worker.poll() is not None:
                        raise ValueError("FIXTURE_WORKER_EXITED")
                finally:
                    try:
                        current = os.lstat(SOCKET)
                    except FileNotFoundError:
                        pass
                    else:
                        if (current.st_dev, current.st_ino) == (identity.st_dev, identity.st_ino):
                            os.unlink(SOCKET)
        finally:
            stop_worker(worker)
    finally:
        if socket_fd is not None and socket_fd != state_fd:
            os.close(socket_fd)
        os.close(state_fd)


if __name__ == "__main__":
    def terminate(*_args):
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, terminate)
    try:
        run(*parse_args(sys.argv))
    except (OSError, ValueError, EOFError) as error:
        sys.exit(str(error))
