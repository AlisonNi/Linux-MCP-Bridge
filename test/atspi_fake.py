# Test-only fake AT-SPI backend for src/atspi_helper.py. Loaded via LB_ATSPI_FAKE_MODULE; never used in production.
import json, os

DEFAULT_TREE = {'apps': [
    {'name': 'gedit', 'pid': 4242, 'role': 'application', 'children': [
        {'role': 'frame', 'name': 'Untitled Document 1 - gedit', 'states': ['active', 'showing', 'visible', 'enabled', 'sensitive'],
         'bounds': {'x': 10, 'y': 20, 'width': 800, 'height': 600}, 'children': [
            {'role': 'push button', 'name': 'Save', 'actions': ['click'], 'states': ['enabled', 'sensitive', 'showing']},
            {'role': 'push button', 'name': 'Greyed', 'actions': ['click'], 'states': ['showing']},
            {'role': 'text', 'name': '', 'text': 'hello', 'editable': True, 'states': ['editable', 'enabled', 'sensitive', 'showing', 'focusable']},
            {'role': 'password text', 'name': 'Secret', 'text': 'hunter2', 'editable': True, 'states': ['editable', 'enabled', 'sensitive']},
            {'role': 'check box', 'name': 'Wrap', 'actions': ['toggle'], 'states': ['enabled', 'sensitive']},
            {'role': 'label', 'name': 'Status line', 'text': 'Ln 1, Col 1'},
            {'role': 'panel', 'name': 'deep', 'children': [{'role': 'panel', 'name': 'deeper', 'children': [
                {'role': 'push button', 'name': 'Deep Button', 'actions': ['press'], 'states': ['enabled', 'sensitive']}]}]}]}]},
    {'name': 'nautilus', 'pid': 5151, 'role': 'application', 'children': [
        {'role': 'frame', 'name': 'Home', 'states': ['showing'], 'children': [
            {'role': 'push button', 'name': 'Back', 'actions': ['click'], 'states': ['enabled', 'sensitive']}]}]},
    {'name': 'gnome-shell', 'pid': 900, 'role': 'application', 'children': [{'role': 'panel', 'name': 'top bar'}]}]}


DEFAULT_X = [
    {'xid': 0x3000001, 'pid': 4242, 'title': 'Untitled Document 1 - gedit', 'wmClass': 'Gedit', 'rect': {'x': 10, 'y': 20, 'width': 800, 'height': 560}},
    {'xid': 0x3200001, 'pid': 5151, 'title': 'Home', 'wmClass': 'Org.gnome.Nautilus', 'rect': {'x': 100, 'y': 50, 'width': 700, 'height': 500}},
    {'xid': 0x3400001, 'pid': 7777, 'title': 'Example - Chromium', 'wmClass': 'Chromium', 'rect': {'x': 900, 'y': 0, 'width': 400, 'height': 700}}]
KEYCODES = {'Control_L': 37, 'Alt_L': 64, 'Shift_L': 50, 'Super_L': 133, 'Return': 36, 'BackSpace': 22, 'a': 38, 'Escape': 9}


class Node:
    def __init__(self, d, pid, parent=None):
        self.role = d.get('role', 'unknown')
        self.name = d.get('name', '')
        self.pid = d.get('pid', pid)
        self.states = list(d.get('states', []))
        self.actions = list(d.get('actions', []))
        self.text = d.get('text')
        self.editable = bool(d.get('editable'))
        self.bounds = d.get('bounds')
        self.dead = False
        self.parent = parent
        self.children = [Node(c, self.pid, self) for c in d.get('children', [])]
        self.performed = []


class FakeBackend:
    def __init__(self, path=None):
        tree = DEFAULT_TREE
        if path:
            with open(path) as f:
                tree = json.load(f)
        self.roots = [Node(a, a.get('pid', 1)) for a in tree['apps']]
        self.notified = []
        self.xwins = [dict(w, rect=dict(w['rect'])) for w in tree.get('x11', DEFAULT_X)]
        self.active = self.xwins[0]['xid'] if self.xwins else 0
        self.screen = (1024, 600) if 'screen' not in tree else tuple(tree['screen'])
        self.events = []
        self.activatable = True
        self.x_broken = False
        self.down = set()
        self.select_all = False
        self.revealed = []
        self.locked = False  # True / False / None (no service) / 'error' (query fails)

    def key(self, n): return id(n)
    def apps(self): return list(self.roots)
    def children(self, n, limit): return [] if n.dead else n.children[:limit]
    def role(self, n): return n.role
    def name(self, n): return n.name
    def pid(self, n): return n.pid
    def states(self, n): return list(n.states)
    def alive(self, n): return not n.dead
    def extents(self, n): return n.bounds
    def actions(self, n): return list(n.actions)

    def do_action(self, n, i):
        n.performed.append(n.actions[i])
        if n.role == 'toggle button':  # popover-like: children become visible when the toggle is used
            for c in n.children:
                if 'showing' not in c.states:
                    c.states.append('showing')
                    self.revealed.append(c)
        if n.actions[i] == 'toggle':
            n.states.remove('checked') if 'checked' in n.states else n.states.append('checked')
        return True

    def has_text(self, n): return n.text is not None
    def text_length(self, n): return len(n.text or '')
    def text(self, n, limit): return (n.text or '')[:limit]
    def is_editable(self, n): return n.editable

    def set_text(self, n, v):
        n.text = v
        return True

    def focus(self, n):
        n.states.append('focused')
        return True

    def notify(self, s, b):
        self.notified.append((s, b))
        return True

    def env_info(self): return {'display': ':fake', 'apps': len(self.roots), 'fake': True}

    def screen_locked(self):
        lf = os.environ.get('LB_ATSPI_FAKE_LOCKFILE')  # node tests flip the lock by creating/removing this file
        if lf:
            return os.path.exists(lf)
        if self.locked == 'error':
            raise RuntimeError('dbus timeout')
        return self.locked

    def lock_diag(self, xid): return {'lockService': 'fake', 'activeWindow': str(self.active)}


    # ----- X11 -----
    def x_windows(self):
        if self.x_broken:
            raise RuntimeError('no X display')
        return [dict(w, active=w['xid'] == self.active, rect=dict(w['rect'])) for w in self.xwins]

    def x_window(self, xid):
        m = [w for w in self.x_windows() if w['xid'] == xid]
        return m[0] if m else None

    def x_active(self): return self.active

    def x_activate(self, xid):
        self.events.append(('activate', xid))
        if self.activatable:
            self.active = xid

    def screen_size(self): return self.screen

    def capture(self, r, fmt):
        self.events.append(('capture', r['x'], r['y'], r['width'], r['height'], fmt))
        if fmt != 'png':
            return b'\xff\xd8 fake ' + json.dumps(r).encode()
        import struct, zlib
        def chunk(t, d):
            return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
        rows = b''.join(b'\x00' + bytes([(x + y) % 256 for x in range(r['width']) for _ in range(3)]) for y in range(r['height']))
        return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', r['width'], r['height'], 8, 2, 0, 0, 0)) +
                chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))

    def mouse(self, x, y, ev): self.events.append(('mouse', x, y, ev))

    def keycode(self, name):
        if name not in KEYCODES:
            raise LookupError(name)
        return KEYCODES[name]

    def _target(self):
        # the first visible editable non-password text of the active window's process ("the focused text view")
        pid = next((w['pid'] for w in self.xwins if w['xid'] == self.active), None)
        stack = [r for r in self.roots if r.pid == pid]
        while stack:
            n = stack.pop(0)
            if n.role == 'text' and n.editable and 'showing' in n.states:
                return n
            stack.extend(n.children)
        return None

    def key_event(self, code, down):
        self.events.append(('key', code, down))
        (self.down.add if down else self.down.discard)(code)
        t = self._target()
        if down and code == 9:  # Escape closes an open popover
            for c in self.revealed:
                c.states.remove('showing')
            self.revealed = []
        if down and code == 38 and 37 in self.down:
            self.select_all = True
        elif down and code == 22 and t is not None:
            t.text = '' if self.select_all else (t.text or '')[:-1]
            self.select_all = False

    def type_char(self, ch):
        self.events.append(('type', ch))
        t = self._target()
        if t is not None:
            t.text = ('' if self.select_all else (t.text or '')) + ch
            self.select_all = False
