# Only a test-owned Unix socket. SO_PASSCRED reports the kernel's real sender PID.
import json
import socket
import struct
import sys

name = sys.argv[1]
address = '\0' + name[1:] if name.startswith('@') else name
sock = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
sock.setsockopt(socket.SOL_SOCKET, socket.SO_PASSCRED, 1)
sock.bind(address)
print(json.dumps({'listening': True}), flush=True)
if len(sys.argv) > 2 and sys.argv[2] == 'hold':
    sys.stdin.read()
elif len(sys.argv) > 2 and sys.argv[2] == 'quiet':
    sys.stdin.readline()
    sock.settimeout(0.15)
    try:
        sock.recvmsg(64, 128)
        print(json.dumps({'empty': False}), flush=True)
    except socket.timeout:
        print(json.dumps({'empty': True}), flush=True)
else:
    sock.settimeout(45 if len(sys.argv) > 2 and sys.argv[2] == 'native' else 5)
    data, ancillary, flags, _ = sock.recvmsg(64, socket.CMSG_SPACE(struct.calcsize('3i')))
    credentials = [struct.unpack('3i', value) for level, kind, value in ancillary
                   if level == socket.SOL_SOCKET and kind == socket.SCM_CREDENTIALS]
    print(json.dumps({'message': data.decode('ascii'), 'credentials': credentials, 'flags': flags}), flush=True)
sock.close()
