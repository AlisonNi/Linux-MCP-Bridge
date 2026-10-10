#!/usr/bin/python3
# Desktop helper for LocalBridge-Linux. Started by src/desktop.cjs with the SYSTEM python 3 (python3-gi, gir1.2-atspi-2.0,
# gir1.2-gtk-3.0). Protocol: one JSON object per line on stdin {"id", "op", "args"}, one JSON object per line on stdout
# {"id", "ok", "result"|"error"}. Diagnostics go to stderr only.
#  - AT-SPI (accessible GTK apps): element tree, find, actions, text. Refs are validated before every action
#    (still alive, same pid and role, inside the leased window); password fields are never read or written.
#  - X11 (any app window): EWMH window identity via libX11 (ctypes), capture via Gdk, input via AT-SPI synthesis (XTEST).
#    Every input checks that the leased window still exists, has the same pid and is the active window; coordinate
#    actions additionally require a screenshot of the unchanged window geometry. Buttons and keys are always released.
#  - Lock screen: while the session screensaver/lock is active (org.gnome.ScreenSaver / org.freedesktop.ScreenSaver on the
#    session bus) screenshots, mouse, keyboard and activation are refused (SCREEN_LOCKED); a failing query counts as locked.
#    System UI processes (gnome-shell: lock screen, top bar, polkit prompts) are never listed or acquirable.
import sys, os, json, time, glob, base64, warnings

VERSION = '0.5.2-dev'
PASSWORD_ROLES = {'password text'}
WINDOW_ROLES = {'frame', 'window', 'dialog', 'alert', 'file chooser', 'color chooser', 'font chooser'}
STATE_NAMES = ('active', 'focused', 'focusable', 'enabled', 'sensitive', 'showing', 'visible', 'checked', 'selected',
               'editable', 'expanded', 'pressed', 'modal', 'defunct', 'indeterminate')
DEFAULT_ACTIONS = ('click', 'press', 'activate', 'toggle', 'jump', 'open')
MAX_REFS = 20000
MAX_NAME = 120
MAX_TEXT = 65536
MAX_SET = 10000
MAX_TYPE = 200
# AT-SPI application names of the desktop shell / lock screen / greeter / auth agents: never listed, never acquirable.
SYSTEM_APPS = {'gnome-shell', 'mutter', 'gnome-screensaver', 'xfce4-screensaver', 'light-locker', 'lightdm', 'gdm',
               'gdm-session-worker', 'unity-greeter', 'polkit-gnome-authentication-agent-1', 'lxpolkit', 'mate-screensaver'}
LOCKED = ('SCREEN_LOCKED: the board screen is locked (or its lock state cannot be read); screenshots, mouse and keyboard '
          'are refused until someone unlocks it at the board. Do not try to unlock it. uia_* element tools still work.')
KEYSYMS = {'CTRL': 'Control_L', 'ALT': 'Alt_L', 'SHIFT': 'Shift_L', 'META': 'Super_L', 'ENTER': 'Return', 'TAB': 'Tab',
           'ESC': 'Escape', 'SPACE': 'space', 'BACKSPACE': 'BackSpace', 'DELETE': 'Delete', 'LEFT': 'Left', 'UP': 'Up',
           'RIGHT': 'Right', 'DOWN': 'Down', 'HOME': 'Home', 'END': 'End', 'PAGEUP': 'Page_Up', 'PAGEDOWN': 'Page_Down'}
KEYSYMS.update({chr(c): chr(c).lower() for c in range(65, 91)})
KEYSYMS.update({str(i): str(i) for i in range(10)})
KEYSYMS.update({'F%d' % i: 'F%d' % i for i in range(1, 13)})


def blocked_hotkey(keys):
    """Desktop-shell shortcuts act outside the acquired window (overview/app launcher, run dialog, terminal, window
    switcher, VT switch, logout): any META combination, any CTRL+ALT combination, ALT+TAB / ALT+ESC / ALT+F1 / ALT+F2."""
    k = set(keys)
    return 'META' in k or {'CTRL', 'ALT'} <= k or ('ALT' in k and bool(k & {'TAB', 'ESC', 'F1', 'F2'}))


class HelperError(Exception):
    pass


def short(s, n=MAX_NAME):
    s = (s or '').replace('\r', ' ').replace('\n', ' ')
    return s if len(s) <= n else s[:n - 1] + '~'


class Core:
    """Ref table, lease scope and all policy checks. The backend does the raw calls (real or fake for tests)."""

    def __init__(self, backend, sleep=time.sleep, clock=time.time):
        self.b = backend
        self.sleep, self.clock = sleep, clock
        self.refs = {}
        self.index = {}
        self.next = 1
        self.shots = {}  # xid -> window rect at the last screenshot

    # ---------- AT-SPI refs ----------
    def reset(self):
        self.refs.clear()
        self.index.clear()
        self.shots.clear()
        return {'refs': 0}

    def _add(self, node, window):
        key = self.b.key(node)
        ref = self.index.get(key)
        if ref in self.refs:
            return ref
        if len(self.refs) >= MAX_REFS:
            for old in sorted(self.refs)[:MAX_REFS // 4]:
                self.index.pop(self.refs.pop(old)['key'], None)
        ref = self.next
        self.next += 1
        self.refs[ref] = {'node': node, 'key': key, 'pid': self.b.pid(node), 'role': self.b.role(node), 'window': window if window else ref}
        self.index[key] = ref
        return ref

    def _get(self, ref, window=None):
        e = self.refs.get(ref) if isinstance(ref, int) else None
        if e is None:
            raise HelperError('STALE_REF: unknown element; list or dump again')
        node = e['node']
        try:
            ok = self.b.alive(node) and self.b.pid(node) == e['pid'] and self.b.role(node) == e['role']
        except Exception:
            ok = False
        if not ok:
            self.index.pop(e['key'], None)
            self.refs.pop(ref, None)
            raise HelperError('STALE_REF: element changed or disappeared; dump again')
        if window is not None and e['window'] != window:
            raise HelperError('OUTSIDE_LEASE: element is not inside the acquired window')
        return node, e

    def _info(self, node, ref, depth=None, with_text=True):
        role = self.b.role(node)
        d = {'ref': ref, 'role': role, 'name': short(self.b.name(node))}
        if depth is not None:
            d['depth'] = depth
        st = self.b.states(node)
        shown = [s for s in st if s in STATE_NAMES]
        if shown:
            d['states'] = shown
        acts = self.b.actions(node)
        if acts:
            d['actions'] = acts[:8]
        if 'showing' in st:  # hidden elements have no meaningful screen position
            ext = self.b.extents(node)
            if ext:
                d['bounds'] = ext
        if with_text and role not in PASSWORD_ROLES and self.b.has_text(node):
            t = self.b.text(node, 200)
            if t:
                d['text'] = short(t, 200)
        if role in PASSWORD_ROLES:
            d['password'] = True
        return d

    def ping(self):
        return {'helper': 'desktop', 'version': VERSION, **self.b.env_info()}

    def _atspi_windows(self):
        out = []
        for app in self.b.apps():
            try:
                app_name, pid = short(self.b.name(app), 60), self.b.pid(app)
                if app_name.lower() in SYSTEM_APPS:
                    continue
                for win in self.b.children(app, 50):
                    role = self.b.role(win)
                    if role in WINDOW_ROLES:
                        out.append((app_name, pid, win, role))
            except Exception:
                continue
        return out

    def _system_pids(self):
        out = set()
        for app in self.b.apps():
            try:
                if (self.b.name(app) or '').lower() in SYSTEM_APPS:
                    out.add(self.b.pid(app))
            except Exception:
                continue
        return out

    def lock_state(self):
        """True = locked, False = unlocked, None = no screensaver service on the session bus. Query errors count as locked."""
        try:
            return self.b.screen_locked()
        except Exception:
            return True

    def forget_shots(self):
        """Called on every acquire/release: whoever holds the lease next must take their own screenshot first."""
        n = len(self.shots)
        self.shots.clear()
        return {'forgotten': n}

    def lock_info(self, xid=None):
        return {'screenLocked': self.lock_state(), **self.b.lock_diag(int(xid) if xid else None)}

    def list_windows(self):
        """X11 client windows (any app) merged with accessible AT-SPI windows (matched by pid + exact title)."""
        acc = []
        for app_name, pid, win, role in self._atspi_windows():
            states = self.b.states(win)
            acc.append({'windowRef': self._add(win, None), 'app': app_name, 'pid': pid, 'title': short(self.b.name(win)),
                        'fullTitle': self.b.name(win), 'role': role, 'active': 'active' in states,
                        'bounds': self.b.extents(win) if 'showing' in states else None})
        out, x11 = [], 'ok'
        try:
            xwins = self.b.x_windows()
        except Exception as e:
            xwins, x11 = [], 'unavailable: ' + short(str(e), 100)
        used = set()
        sys_pids = self._system_pids() if xwins else set()
        for xw in xwins:
            if xw['pid'] in sys_pids:
                continue
            cands = [a for a in acc if a['pid'] == xw['pid'] and a['fullTitle'] == xw['title'] and a['windowRef'] not in used]
            a = cands[0] if len(cands) == 1 else None
            if a:
                used.add(a['windowRef'])
            out.append({'windowId': str(xw['xid']), 'windowRef': a['windowRef'] if a else None, 'app': a['app'] if a else xw.get('wmClass', ''),
                        'pid': xw['pid'], 'title': short(xw['title']), 'active': xw['active'], 'minimized': xw.get('minimized', False),
                        'bounds': xw['rect'], 'accessible': a is not None})
        for a in acc:
            if a['windowRef'] not in used:
                out.append({'windowId': None, 'windowRef': a['windowRef'], 'app': a['app'], 'pid': a['pid'], 'title': a['title'],
                            'active': a['active'], 'minimized': False, 'bounds': a['bounds'], 'accessible': True})
        return {'windows': out, 'x11': x11, 'screenLocked': self.lock_state()}

    def acquire_info(self, windowRef=None, windowId=None):
        """Resolve a listed window to its AT-SPI ref and/or X11 id without changing anything."""
        if windowRef is not None:
            node, e = self._get(windowRef)
            if e['window'] != windowRef or e['role'] not in WINDOW_ROLES:
                raise HelperError('INVALID_WINDOW: windowRef is not a listed window')
            pid, title = self.b.pid(node), self.b.name(node)
            xid = None
            try:
                m = [w for w in self.b.x_windows() if w['pid'] == pid and w['title'] == title]
                xid = m[0]['xid'] if len(m) == 1 else None
            except Exception:
                pass
            return {'windowRef': windowRef, 'windowId': str(xid) if xid else None, 'pid': pid, 'title': short(title)}
        try:
            xid = int(windowId)
        except (TypeError, ValueError):
            raise HelperError('INVALID_WINDOW: windowRef or windowId required')
        xw = self.b.x_window(xid)
        if not xw:
            raise HelperError('TARGET_CHANGED: window no longer exists; list windows again')
        if xw['pid'] in self._system_pids():
            raise HelperError('SYSTEM_UI: the desktop shell, lock screen and system dialogs cannot be controlled')
        ref = None
        m = [(win, app) for app, pid, win, role in self._atspi_windows() if pid == xw['pid'] and self.b.name(win) == xw['title']]
        if len(m) == 1:
            ref = self._add(m[0][0], None)
        return {'windowRef': ref, 'windowId': str(xid), 'pid': xw['pid'], 'title': short(xw['title'])}

    def _walk(self, root, max_depth, max_nodes, showing_only=False, deadline_s=8.0):
        start, stack, seen = self.clock(), [(root, 0)], 0
        while stack:
            if seen >= max_nodes or self.clock() - start > deadline_s:
                yield None, None, True
                return
            node, depth = stack.pop()
            if showing_only and depth > 0 and 'showing' not in self.b.states(node):
                continue
            seen += 1
            yield node, depth, False
            if depth < max_depth:
                kids = self.b.children(node, 500)
                for c in reversed(kids):
                    stack.append((c, depth + 1))

    def dump(self, window, ref=None, maxDepth=6, maxNodes=300, showingOnly=False):
        root, _ = self._get(ref if ref is not None else window, window)
        nodes, truncated = [], False
        for node, depth, cut in self._walk(root, max(0, min(int(maxDepth), 12)), max(1, min(int(maxNodes), 1000)), bool(showingOnly)):
            if cut:
                truncated = True
                break
            try:
                nodes.append(self._info(node, self._add(node, window), depth))
            except Exception:
                continue
        return {'nodes': nodes, 'truncated': truncated}

    def find(self, window, name=None, nameContains=None, role=None, maxResults=20, maxNodes=3000, showingOnly=False):
        root, _ = self._get(window, window)
        if not (name or nameContains or role):
            raise HelperError('INVALID_QUERY: name, nameContains or role required')
        want = (nameContains or '').lower()
        found, truncated = [], False
        for node, depth, cut in self._walk(root, 20, max(1, min(int(maxNodes), 5000)), bool(showingOnly)):
            if cut:
                truncated = True
                break
            try:
                n, r = self.b.name(node) or '', self.b.role(node)
                if (name is None or n == name) and (not want or want in n.lower()) and (role is None or r == role):
                    found.append(self._info(node, self._add(node, window), depth, with_text=False))
                    if len(found) >= max(1, min(int(maxResults), 100)):
                        break
            except Exception:
                continue
        return {'elements': found, 'truncated': truncated}

    def invoke(self, window, ref, action=None):
        node, e = self._get(ref, window)
        acts = self.b.actions(node)
        if not acts:
            raise HelperError('NO_ACTION: element has no actions; try uia_focus or another element')
        if action:
            low = [a.lower() for a in acts]
            if action.lower() not in low:
                raise HelperError('NO_ACTION: available actions: ' + ', '.join(acts[:8]))
            idx = low.index(action.lower())
        else:
            idx = next((i for i, a in enumerate(acts) if a.lower() in DEFAULT_ACTIONS), 0)
        states = self.b.states(node)
        if 'sensitive' not in states and 'enabled' not in states:
            raise HelperError('DISABLED: element is not enabled')
        ok = self.b.do_action(node, idx)
        return {'ref': ref, 'action': acts[idx], 'performed': bool(ok)}

    def set_value(self, window, ref, value):
        node, e = self._get(ref, window)
        if e['role'] in PASSWORD_ROLES:
            raise HelperError('PASSWORD_FIELD: refusing to write password fields')
        if not isinstance(value, str) or len(value) > MAX_SET:
            raise HelperError('INVALID_VALUE: text up to %d characters' % MAX_SET)
        if not self.b.is_editable(node) or 'editable' not in self.b.states(node):
            raise HelperError('NOT_EDITABLE: element does not accept text')
        ok = self.b.set_text(node, value)
        return {'ref': ref, 'written': bool(ok), 'length': len(value)}

    def read_text(self, window, ref, maxChars=MAX_TEXT):
        node, e = self._get(ref, window)
        if e['role'] in PASSWORD_ROLES:
            raise HelperError('PASSWORD_FIELD: refusing to read password fields')
        if not self.b.has_text(node):
            return {'ref': ref, 'text': self.b.name(node) or '', 'source': 'name'}
        limit = max(1, min(int(maxChars), MAX_TEXT))
        total = self.b.text_length(node)
        return {'ref': ref, 'text': self.b.text(node, limit), 'totalChars': total, 'truncated': total > limit, 'source': 'text'}

    def focus(self, window, ref):
        node, _ = self._get(ref, window)
        return {'ref': ref, 'focused': bool(self.b.focus(node))}

    def notify(self, summary, body):
        return {'shown': bool(self.b.notify(short(summary, 80), short(body, 200)))}

    # ---------- X11 ----------
    def _guard(self, xid, pid):
        if self.lock_state() is True:
            raise HelperError(LOCKED)
        xw = self.b.x_window(int(xid)) if xid else None
        if not xw or xw['pid'] != pid:
            raise HelperError('TARGET_CHANGED: the acquired window is gone or belongs to another process; list windows and acquire again')
        if self.b.x_active() != int(xid):
            raise HelperError('FOCUS_LOST: the acquired window is not the active window; acquire it again (this re-activates it)')
        return xw

    def activate(self, xid, waitMs=1500):
        if self.lock_state() is True:
            return {'activated': False, 'screenLocked': True}
        self.b.x_activate(int(xid))
        end = self.clock() + waitMs / 1000.0
        while True:
            if self.b.x_active() == int(xid):
                return {'activated': True}
            if self.clock() >= end:
                return {'activated': False}
            self.sleep(0.05)

    def screenshot(self, xid, pid, format='png'):
        xw = self._guard(xid, pid)
        r = dict(xw['rect'])
        sw, sh = self.b.screen_size()
        x0, y0 = max(0, r['x']), max(0, r['y'])
        x1, y1 = min(sw, r['x'] + r['width']), min(sh, r['y'] + r['height'])
        if x1 - x0 < 1 or y1 - y0 < 1:
            raise HelperError('CAPTURE_FAILED: window is off screen')
        clip = {'x': x0, 'y': y0, 'width': x1 - x0, 'height': y1 - y0}
        data = self.b.capture(clip, 'jpeg' if format == 'jpeg' else 'png')
        self.shots[int(xid)] = clip
        return {'image': base64.b64encode(data).decode('ascii'), 'mimeType': 'image/jpeg' if format == 'jpeg' else 'image/png',
                'width': clip['width'], 'height': clip['height'], 'screenBounds': clip,
                'coordinates': 'window-relative pixels; (0,0) is the image top-left'}

    def _point(self, xid, pid, x, y):
        xw = self._guard(xid, pid)
        shot = self.shots.get(int(xid))
        if not shot:
            raise HelperError('NO_SCREENSHOT: take desktop_screenshot before coordinate actions')
        sw, sh = self.b.screen_size()
        r = xw['rect']
        now = {'x': max(0, r['x']), 'y': max(0, r['y'])}
        now['width'] = min(sw, r['x'] + r['width']) - now['x']
        now['height'] = min(sh, r['y'] + r['height']) - now['y']
        if now != shot:
            raise HelperError('GEOMETRY_CHANGED: window moved or resized since the last screenshot; take a new screenshot')
        if not (0 <= x < shot['width'] and 0 <= y < shot['height']):
            raise HelperError('OUT_OF_BOUNDS: point outside the acquired window image (%dx%d)' % (shot['width'], shot['height']))
        return shot['x'] + int(x), shot['y'] + int(y)

    def move(self, xid, pid, x, y):
        sx, sy = self._point(xid, pid, x, y)
        self.b.mouse(sx, sy, 'abs')
        return {'moved': True, 'x': x, 'y': y}

    def click(self, xid, pid, x, y, button='left', count=1):
        sx, sy = self._point(xid, pid, x, y)
        b = '1' if button == 'left' else '3'
        if int(count) == 2 and b == '1':
            self.b.mouse(sx, sy, 'b1d')
        else:
            for i in range(max(1, min(int(count), 2))):
                self.b.mouse(sx, sy, 'b%sc' % b)
        return {'clicked': True, 'x': x, 'y': y, 'button': button, 'count': int(count)}

    def scroll(self, xid, pid, x, y, ticks):
        sx, sy = self._point(xid, pid, x, y)
        t = max(-10, min(int(ticks), 10))
        self.b.mouse(sx, sy, 'abs')
        for i in range(abs(t)):
            self.b.mouse(sx, sy, 'b4c' if t > 0 else 'b5c')
            self.sleep(0.03)
        return {'scrolled': t}

    def drag(self, xid, pid, startX, startY, endX, endY, durationMs=700):
        sx, sy = self._point(xid, pid, startX, startY)
        ex, ey = self._point(xid, pid, endX, endY)
        dur = max(100, min(int(durationMs), 3000)) / 1000.0
        steps = max(5, int(dur / 0.03))
        pressed = False
        cx, cy = sx, sy
        try:
            self.b.mouse(sx, sy, 'abs')
            self.b.mouse(sx, sy, 'b1p')
            pressed = True
            for i in range(1, steps + 1):
                cx, cy = int(sx + (ex - sx) * i / steps), int(sy + (ey - sy) * i / steps)
                self.b.mouse(cx, cy, 'abs')
                self.sleep(dur / steps)
                if i % 5 == 0 and self.lock_state() is True:
                    raise HelperError('SCREEN_LOCKED: the screen locked during drag; mouse button released')
                if i % 5 == 0 and self.b.x_active() != int(xid):
                    raise HelperError('FOCUS_LOST: focus changed during drag; mouse button released')
        finally:
            if pressed:
                self.b.mouse(cx, cy, 'b1r')
        return {'dragged': True, 'from': [startX, startY], 'to': [endX, endY]}

    def type_text(self, xid, pid, text):
        if not isinstance(text, str) or not text or len(text) > MAX_TYPE:
            raise HelperError('INVALID_VALUE: 1-%d characters per call' % MAX_TYPE)
        self._guard(xid, pid)
        for i, ch in enumerate(text):
            if i and self.lock_state() is True:  # every character: nothing may reach a lock screen password field
                raise HelperError('SCREEN_LOCKED: the screen locked while typing; %d of %d characters typed, the rest were NOT typed' % (i, len(text)))
            if i and i % 20 == 0 and self.b.x_active() != int(xid):
                raise HelperError('FOCUS_LOST: focus changed while typing; %d of %d characters typed' % (i, len(text)))
            self.b.type_char(ch)
            self.sleep(0.012)
        return {'typed': len(text)}

    def press_keys(self, xid, pid, keys):
        if not isinstance(keys, list) or not 1 <= len(keys) <= 4 or any(k not in KEYSYMS for k in keys):
            raise HelperError('INVALID_KEYS: 1-4 keys from the supported list')
        if blocked_hotkey(keys):
            raise HelperError('HOTKEY_BLOCKED: desktop shortcuts (META, CTRL+ALT+..., ALT+TAB/ESC/F1/F2) act outside the acquired window and are not allowed')
        self._guard(xid, pid)
        try:
            codes = [self.b.keycode(KEYSYMS[k]) for k in keys]
        except HelperError:
            raise
        except Exception as e:
            raise HelperError('KEY_UNAVAILABLE: %s is not on the current keyboard layout' % short(str(e), 40))
        pressed = []
        try:
            for c in codes:
                self.b.key_event(c, True)
                pressed.append(c)
        finally:
            for c in reversed(pressed):
                self.b.key_event(c, False)
        return {'pressed': keys}

    def wait_window(self, title, pid, timeoutMs=5000):
        end = self.clock() + max(100, min(int(timeoutMs), 10000)) / 1000.0
        while True:
            m = [w for w in self.b.x_windows() if w['title'] == title and w['pid'] == pid]
            if len(m) > 1:
                raise HelperError('AMBIGUOUS: several windows with this exact title in the process')
            if m:
                return {'windowId': str(m[0]['xid']), 'pid': pid, 'title': short(title)}
            if self.clock() >= end:
                raise HelperError('WAIT_TIMEOUT: no window with this exact title appeared; the opener is NOT repeated')
            self.sleep(0.15)


class _X11:
    """Minimal EWMH access through libX11 (ctypes). Errors on vanished windows are ignored, never fatal."""

    def __init__(self):
        import ctypes as C
        self.C = C
        X = C.cdll.LoadLibrary('libX11.so.6')
        vp, ul, ci, cl, cu = C.c_void_p, C.c_ulong, C.c_int, C.c_long, C.c_uint
        X.XOpenDisplay.restype, X.XOpenDisplay.argtypes = vp, [C.c_char_p]
        X.XDefaultRootWindow.restype, X.XDefaultRootWindow.argtypes = ul, [vp]
        X.XInternAtom.restype, X.XInternAtom.argtypes = ul, [vp, C.c_char_p, ci]
        X.XGetWindowProperty.restype = ci
        X.XGetWindowProperty.argtypes = [vp, ul, ul, cl, cl, ci, ul, C.POINTER(ul), C.POINTER(ci), C.POINTER(ul), C.POINTER(ul), C.POINTER(vp)]
        X.XFree.argtypes = [vp]
        X.XGetGeometry.restype = ci
        X.XGetGeometry.argtypes = [vp, ul, C.POINTER(ul), C.POINTER(ci), C.POINTER(ci), C.POINTER(cu), C.POINTER(cu), C.POINTER(cu), C.POINTER(cu)]
        X.XTranslateCoordinates.restype = ci
        X.XTranslateCoordinates.argtypes = [vp, ul, ul, ci, ci, C.POINTER(ci), C.POINTER(ci), C.POINTER(ul)]
        X.XSendEvent.restype, X.XSendEvent.argtypes = ci, [vp, ul, ci, cl, vp]
        X.XFlush.argtypes = [vp]
        X.XSync.argtypes = [vp, ci]
        X.XGetInputFocus.argtypes = [vp, C.POINTER(ul), C.POINTER(ci)]
        X.XQueryTree.restype = ci
        X.XQueryTree.argtypes = [vp, ul, C.POINTER(ul), C.POINTER(ul), C.POINTER(vp), C.POINTER(cu)]
        handler_t = C.CFUNCTYPE(ci, vp, vp)
        self._handler = handler_t(lambda d, e: 0)
        X.XSetErrorHandler.restype, X.XSetErrorHandler.argtypes = vp, [handler_t]
        X.XSetErrorHandler(self._handler)
        self.X = X
        self.dpy = X.XOpenDisplay(None)
        if not self.dpy:
            raise HelperError('DESKTOP_UNAVAILABLE: cannot open the X display')
        self.root = X.XDefaultRootWindow(self.dpy)
        self.atoms = {}

        class XClientMessageEvent(C.Structure):
            _fields_ = [('type', ci), ('serial', ul), ('send_event', ci), ('display', vp), ('window', ul),
                        ('message_type', ul), ('format', ci), ('data', cl * 5)]

        class XEvent(C.Union):
            _fields_ = [('xclient', XClientMessageEvent), ('pad', cl * 24)]
        self.XEvent = XEvent

    def atom(self, name):
        if name not in self.atoms:
            self.atoms[name] = self.X.XInternAtom(self.dpy, name.encode(), 0)
        return self.atoms[name]

    def prop(self, win, name, length=4096):
        C = self.C
        t, f, n, after, data = C.c_ulong(), C.c_int(), C.c_ulong(), C.c_ulong(), C.c_void_p()
        st = self.X.XGetWindowProperty(self.dpy, win, self.atom(name), 0, length, 0, 0, C.byref(t), C.byref(f), C.byref(n), C.byref(after), C.byref(data))
        if st != 0 or not data.value:
            return None
        try:
            if f.value == 32:
                arr = C.cast(data, C.POINTER(C.c_ulong))  # format-32 items are C longs
                return [arr[i] for i in range(n.value)]
            if f.value == 8:
                return C.string_at(data, n.value)
            return None
        finally:
            self.X.XFree(data)

    def text(self, win, name):
        v = self.prop(win, name)
        return v.decode('utf-8', 'replace') if isinstance(v, bytes) else None

    def rect(self, win):
        C = self.C
        root, x, y, w, h, bw, depth = C.c_ulong(), C.c_int(), C.c_int(), C.c_uint(), C.c_uint(), C.c_uint(), C.c_uint()
        if not self.X.XGetGeometry(self.dpy, win, C.byref(root), C.byref(x), C.byref(y), C.byref(w), C.byref(h), C.byref(bw), C.byref(depth)):
            return None
        rx, ry, child = C.c_int(), C.c_int(), C.c_ulong()
        if not self.X.XTranslateCoordinates(self.dpy, win, self.root, 0, 0, C.byref(rx), C.byref(ry), C.byref(child)):
            return None
        x0, y0, W, H = rx.value, ry.value, w.value, h.value
        g = self.prop(win, '_GTK_FRAME_EXTENTS')  # client-side decorations: invisible shadow margins inside the window
        if g and len(g) == 4:
            x0, y0, W, H = x0 + g[0], y0 + g[2], W - g[0] - g[1], H - g[2] - g[3]
        n = self.prop(win, '_NET_FRAME_EXTENTS')  # server-side decorations: title bar/borders outside the window
        if n and len(n) == 4:
            x0, y0, W, H = x0 - n[0], y0 - n[2], W + n[0] + n[1], H + n[2] + n[3]
        return {'x': x0, 'y': y0, 'width': W, 'height': H}

    def window(self, xid):
        clients = self.prop(self.root, '_NET_CLIENT_LIST') or []
        if xid not in clients:
            return None
        types = set(self.prop(xid, '_NET_WM_WINDOW_TYPE') or [])
        if types & {self.atom('_NET_WM_WINDOW_TYPE_DESKTOP'), self.atom('_NET_WM_WINDOW_TYPE_DOCK')}:
            return None
        pid = (self.prop(xid, '_NET_WM_PID') or [0])[0]
        title = self.text(xid, '_NET_WM_NAME') or self.text(xid, 'WM_NAME') or ''
        cls = self.prop(xid, 'WM_CLASS')
        wm_class = cls.split(b'\0')[1].decode('utf-8', 'replace') if isinstance(cls, bytes) and cls.count(b'\0') >= 2 else ''
        state = set(self.prop(xid, '_NET_WM_STATE') or [])
        r = self.rect(xid)
        if r is None:
            return None
        return {'xid': xid, 'pid': pid, 'title': title, 'wmClass': wm_class, 'rect': r,
                'minimized': self.atom('_NET_WM_STATE_HIDDEN') in state, 'active': xid == self.active()}

    def windows(self):
        out = []
        for xid in self.prop(self.root, '_NET_CLIENT_LIST') or []:
            w = self.window(xid)
            if w:
                out.append(w)
        return out

    def active(self):
        v = self.prop(self.root, '_NET_ACTIVE_WINDOW')
        return v[0] if v else 0

    def input_focus(self):
        C = self.C
        w, rev = C.c_ulong(), C.c_int()
        self.X.XGetInputFocus(self.dpy, C.byref(w), C.byref(rev))
        return w.value

    def within(self, w, top):
        """Is X window w the window top or one of its descendants (diagnostics only)."""
        C = self.C
        for _ in range(64):
            if w == top:
                return True
            if w in (0, 1, self.root):
                return False
            root, parent, kids, n = C.c_ulong(), C.c_ulong(), C.c_void_p(), C.c_uint()
            if not self.X.XQueryTree(self.dpy, w, C.byref(root), C.byref(parent), C.byref(kids), C.byref(n)):
                return False
            if kids.value:
                self.X.XFree(kids)
            w = parent.value
        return False

    def _xtest(self):
        """libXtst plus a spare (unmapped) keycode for characters that are not on the keyboard layout."""
        if getattr(self, '_xt', None) is None:
            C, X = self.C, self.X
            Xt = C.cdll.LoadLibrary('libXtst.so.6')
            Xt.XTestFakeKeyEvent.restype = C.c_int
            Xt.XTestFakeKeyEvent.argtypes = [C.c_void_p, C.c_uint, C.c_int, C.c_ulong]
            X.XDisplayKeycodes.argtypes = [C.c_void_p, C.POINTER(C.c_int), C.POINTER(C.c_int)]
            X.XGetKeyboardMapping.restype = C.POINTER(C.c_ulong)
            X.XGetKeyboardMapping.argtypes = [C.c_void_p, C.c_ubyte, C.c_int, C.POINTER(C.c_int)]
            X.XChangeKeyboardMapping.argtypes = [C.c_void_p, C.c_int, C.c_int, C.POINTER(C.c_ulong), C.c_int]
            lo, hi, per = C.c_int(), C.c_int(), C.c_int()
            X.XDisplayKeycodes(self.dpy, C.byref(lo), C.byref(hi))
            n = hi.value - lo.value + 1
            m = X.XGetKeyboardMapping(self.dpy, lo.value, n, C.byref(per))
            if not m:
                raise HelperError('KEY_UNAVAILABLE: cannot read the keyboard mapping')
            spare = None
            try:
                for i in range(n - 1, 0, -1):  # highest keycode with no keysyms at all
                    if all(m[i * per.value + j] == 0 for j in range(per.value)):
                        spare = lo.value + i
                        break
            finally:
                X.XFree(m)
            if spare is None:
                raise HelperError('KEY_UNAVAILABLE: no spare keycode for Unicode input')
            self._xt, self._spare = Xt, spare
        return self._xt

    def type_unicode(self, ch, sleep):
        """Type one character by temporarily mapping it to the spare keycode (the xdotool method); always restores."""
        Xt, C, X = self._xtest(), self.C, self.X
        cp = ord(ch)
        ks = cp if (0x20 <= cp <= 0x7e or 0xa0 <= cp <= 0xff) else 0x1000000 + cp
        X.XChangeKeyboardMapping(self.dpy, self._spare, 2, (C.c_ulong * 2)(ks, ks), 1)
        X.XSync(self.dpy, 0)
        sleep(0.04)  # let the focused client process MappingNotify first
        try:
            Xt.XTestFakeKeyEvent(self.dpy, self._spare, 1, 0)
            Xt.XTestFakeKeyEvent(self.dpy, self._spare, 0, 0)
            X.XSync(self.dpy, 0)
            sleep(0.04)
        finally:
            X.XChangeKeyboardMapping(self.dpy, self._spare, 2, (C.c_ulong * 2)(0, 0), 1)
            X.XSync(self.dpy, 0)

    def activate(self, xid):
        ev = self.XEvent()
        ev.xclient.type = 33  # ClientMessage
        ev.xclient.send_event = 1
        ev.xclient.display = self.dpy
        ev.xclient.window = xid
        ev.xclient.message_type = self.atom('_NET_ACTIVE_WINDOW')
        ev.xclient.format = 32
        ev.xclient.data[0] = 2  # source indication: pager / direct user request
        ev.xclient.data[1] = 0  # CurrentTime
        self.X.XSendEvent(self.dpy, self.root, 0, (1 << 20) | (1 << 19), self.C.byref(ev))
        self.X.XFlush(self.dpy)


class RealBackend:
    def __init__(self):
        os.environ.setdefault('DBUS_SESSION_BUS_ADDRESS', 'unix:path=/run/user/%d/bus' % os.getuid())
        if 'DISPLAY' not in os.environ:
            xs = sorted(glob.glob('/tmp/.X11-unix/X*'))
            if xs:
                os.environ['DISPLAY'] = ':' + xs[0].rsplit('X', 1)[1]
        warnings.simplefilter('ignore')
        import gi
        gi.require_version('Atspi', '2.0')
        from gi.repository import Atspi, Gio, GLib
        self.A, self.Gio, self.GLib = Atspi, Gio, GLib
        Atspi.init()
        try:
            Atspi.set_timeout(2000, 5000)
        except Exception:
            pass
        self._ifaces = {}
        self._x = None
        self._gdk = None

    # ----- AT-SPI -----
    def key(self, n):
        # libatspi caches one Accessible object per (bus name, path) and we hold a reference, so identity is stable.
        return id(n)

    def ifaces(self, n):
        k = id(n)
        hit = self._ifaces.get(k)
        if hit is not None and hit[0] is n:
            return hit[1]
        try:
            v = set(n.get_interfaces())
        except Exception:
            v = set()
        if len(self._ifaces) > 30000:
            self._ifaces.clear()
        self._ifaces[k] = (n, v)
        return v

    def apps(self):
        d = self.A.get_desktop(0)
        return [c for c in (d.get_child_at_index(i) for i in range(d.get_child_count())) if c is not None]

    def children(self, n, limit):
        try:
            k = min(n.get_child_count(), limit)
        except Exception:
            return []
        out = []
        for i in range(k):
            try:
                c = n.get_child_at_index(i)
                if c is not None:
                    out.append(c)
            except Exception:
                pass
        return out

    def role(self, n):
        return n.get_role_name()

    def name(self, n):
        try:
            return n.get_name() or ''
        except Exception:
            return ''

    def pid(self, n):
        return n.get_process_id()

    def states(self, n):
        try:
            return [self.A.StateType(s).value_nick for s in n.get_state_set().get_states()]
        except Exception:
            return []

    def alive(self, n):
        try:
            return n.get_role() != self.A.Role.INVALID and 'defunct' not in self.states(n)
        except Exception:
            return False

    def extents(self, n):
        if 'Component' not in self.ifaces(n):
            return None
        try:
            e = self.A.Component.get_extents(n, self.A.CoordType.SCREEN)
            if e.width <= 0 or e.height <= 0 or e.x < -10000 or e.y < -10000:
                return None
            return {'x': e.x, 'y': e.y, 'width': e.width, 'height': e.height}
        except Exception:
            return None

    def actions(self, n):
        if 'Action' not in self.ifaces(n):
            return []
        try:
            return [self.A.Action.get_action_name(n, i) for i in range(self.A.Action.get_n_actions(n))]
        except Exception:
            return []

    def do_action(self, n, i):
        return self.A.Action.do_action(n, i)

    def has_text(self, n):
        return 'Text' in self.ifaces(n)

    def text_length(self, n):
        return self.A.Text.get_character_count(n)

    def text(self, n, limit):
        try:
            return self.A.Text.get_text(n, 0, min(self.A.Text.get_character_count(n), limit))
        except Exception:
            return ''

    def is_editable(self, n):
        return 'EditableText' in self.ifaces(n)

    def set_text(self, n, value):
        return self.A.EditableText.set_text_contents(n, value)

    def focus(self, n):
        return self.A.Component.grab_focus(n) if 'Component' in self.ifaces(n) else False

    def notify(self, summary, body):
        try:
            bus = self.Gio.bus_get_sync(self.Gio.BusType.SESSION, None)
            args = self.GLib.Variant('(susssasa{sv}i)', ('LocalBridge', 0, 'dialog-warning', summary, body, [], {}, 10000))
            bus.call_sync('org.freedesktop.Notifications', '/org/freedesktop/Notifications', 'org.freedesktop.Notifications',
                          'Notify', args, None, self.Gio.DBusCallFlags.NONE, 3000, None)
            return True
        except Exception:
            return False

    def env_info(self):
        return {'display': os.environ.get('DISPLAY'), 'apps': len(self.apps())}

    _lock_source = None

    def screen_locked(self):
        """GetActive of the session screensaver (GNOME first). None only if neither service exists; other errors raise."""
        GLib, Gio = self.GLib, self.Gio
        bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        for name, path in (('org.gnome.ScreenSaver', '/org/gnome/ScreenSaver'),
                           ('org.freedesktop.ScreenSaver', '/org/freedesktop/ScreenSaver')):
            try:
                r = bus.call_sync(name, path, name, 'GetActive', None, GLib.VariantType.new('(b)'),
                                  Gio.DBusCallFlags.NO_AUTO_START, 1000, None)
            except GLib.Error as e:
                if 'ServiceUnknown' in str(e) or 'NameHasNoOwner' in str(e):
                    continue
                raise
            self._lock_source = name
            return bool(r.unpack()[0])
        self._lock_source = None
        return None

    def lock_diag(self, xid):
        d = {'lockService': self._lock_source}
        try:
            x = self.x()
            f, act = x.input_focus(), x.active()
            d.update({'activeWindow': str(act), 'inputFocus': str(f), 'inputFocusInActive': x.within(f, act) if act else False})
            if xid:
                d['inputFocusInTarget'] = x.within(f, xid)
        except Exception as e:
            d['x11'] = 'unavailable: ' + short(str(e), 80)
        return d

    # ----- X11 -----
    def gdk(self):
        if self._gdk is None:
            import gi
            gi.require_version('Gdk', '3.0')
            from gi.repository import Gdk
            if Gdk.Display.get_default() is None:
                try:
                    Gdk.init_check([])
                except Exception:
                    pass
            if Gdk.Display.get_default() is None:
                raise HelperError('DESKTOP_UNAVAILABLE: Gdk cannot open the display')
            self._gdk = Gdk
        return self._gdk

    def x(self):
        if self._x is None:
            self.gdk()  # Gdk first: it installs its own X error handler, ours (ignore) replaces it afterwards
            self._x = _X11()
        return self._x

    def x_windows(self):
        return self.x().windows()

    def x_window(self, xid):
        return self.x().window(xid)

    def x_active(self):
        return self.x().active()

    def x_activate(self, xid):
        self.x().activate(xid)

    def screen_size(self):
        root = self.gdk().get_default_root_window()
        return root.get_width(), root.get_height()

    def capture(self, r, fmt):
        Gdk = self.gdk()
        pb = Gdk.pixbuf_get_from_window(Gdk.get_default_root_window(), r['x'], r['y'], r['width'], r['height'])
        if pb is None:
            raise HelperError('CAPTURE_FAILED: could not read the screen')
        px = pb.get_pixels()
        step = max(1, len(px) // 97)
        if len(set(px[i] for i in range(0, len(px), step))) <= 1:
            raise HelperError('CAPTURE_BLANK: the captured image is uniform; the compositor may block root-window capture')
        ok, buf = pb.save_to_bufferv('jpeg', ['quality'], ['80']) if fmt == 'jpeg' else pb.save_to_bufferv('png', [], [])
        if not ok:
            raise HelperError('CAPTURE_FAILED: encoding failed')
        return bytes(buf)

    def mouse(self, x, y, ev):
        self.A.generate_mouse_event(int(x), int(y), ev)

    def keycode(self, keysym_name):
        Gdk = self.gdk()
        kv = Gdk.keyval_from_name(keysym_name)
        ok, keys = Gdk.Keymap.get_for_display(Gdk.Display.get_default()).get_entries_for_keyval(kv)
        if not ok or not keys:
            raise HelperError('KEY_UNAVAILABLE: %s is not on the current keyboard layout' % keysym_name)
        best = sorted(keys, key=lambda k: (k.group, k.level))[0]
        return best.keycode

    def key_event(self, code, down):
        self.A.generate_keyboard_event(code, None, self.A.KeySynthType.PRESS if down else self.A.KeySynthType.RELEASE)

    def type_char(self, ch):
        if ch in '\n\t':
            code = self.keycode('Return' if ch == '\n' else 'Tab')
            self.key_event(code, True)
            self.key_event(code, False)
            return
        if 0x20 <= ord(ch) <= 0x7e:
            # printable ASCII is on every layout; AT-SPI adds Shift where needed
            if self.A.generate_keyboard_event(0, ch, self.A.KeySynthType.STRING) is False:
                raise HelperError('TYPE_FAILED: keyboard synthesis refused')
            return
        # AT-SPI 2.36 silently drops characters that are not on the layout (e.g. Chinese): use XTEST + spare keycode
        self.x().type_unicode(ch, time.sleep)


def handle(core, req):
    op, a = req.get('op'), req.get('args') or {}
    w = a.get('window')
    xid, pid = a.get('xid'), a.get('pid')
    if op == 'ping':
        return core.ping()
    if op == 'reset':
        return core.reset()
    if op == 'list_windows':
        return core.list_windows()
    if op == 'acquire_info':
        return core.acquire_info(a.get('windowRef'), a.get('windowId'))
    if op == 'activate':
        return core.activate(xid)
    if op == 'forget_shots':
        return core.forget_shots()
    if op == 'lock_info':
        return core.lock_info(xid)
    if op == 'dump':
        return core.dump(w, a.get('ref'), a.get('maxDepth', 6), a.get('maxNodes', 300), a.get('showingOnly', False))
    if op == 'find':
        return core.find(w, a.get('name'), a.get('nameContains'), a.get('role'), a.get('maxResults', 20), a.get('maxNodes', 3000), a.get('showingOnly', False))
    if op == 'invoke':
        return core.invoke(w, a.get('ref'), a.get('action'))
    if op == 'set_value':
        return core.set_value(w, a.get('ref'), a.get('value'))
    if op == 'read_text':
        return core.read_text(w, a.get('ref'), a.get('maxChars', MAX_TEXT))
    if op == 'focus':
        return core.focus(w, a.get('ref'))
    if op == 'notify':
        return core.notify(a.get('summary', ''), a.get('body', ''))
    if op == 'screenshot':
        return core.screenshot(xid, pid, a.get('format', 'png'))
    if op == 'move':
        return core.move(xid, pid, a.get('x'), a.get('y'))
    if op == 'click':
        return core.click(xid, pid, a.get('x'), a.get('y'), a.get('button', 'left'), a.get('count', 1))
    if op == 'scroll':
        return core.scroll(xid, pid, a.get('x'), a.get('y'), a.get('ticks', 0))
    if op == 'drag':
        return core.drag(xid, pid, a.get('startX'), a.get('startY'), a.get('endX'), a.get('endY'), a.get('durationMs', 700))
    if op == 'type_text':
        return core.type_text(xid, pid, a.get('text'))
    if op == 'press_keys':
        return core.press_keys(xid, pid, a.get('keys'))
    if op == 'wait_window':
        return core.wait_window(a.get('title'), pid, a.get('timeoutMs', 5000))
    raise HelperError('UNKNOWN_OP')


def serve(core, stdin=sys.stdin, stdout=sys.stdout):
    for line in stdin:
        line = line.strip()
        if not line:
            continue
        rid = None
        try:
            req = json.loads(line)
            rid = req.get('id')
            resp = {'id': rid, 'ok': True, 'result': handle(core, req)}
        except HelperError as e:
            resp = {'id': rid, 'ok': False, 'error': str(e)}
        except Exception as e:
            resp = {'id': rid, 'ok': False, 'error': 'DESKTOP_ERROR: ' + short('%s: %s' % (type(e).__name__, e), 200)}
        stdout.write(json.dumps(resp) + '\n')  # ASCII-only JSON: independent of the board locale
        stdout.flush()


def main():
    try:
        sys.stdin.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass
    fake = os.environ.get('LB_ATSPI_FAKE_MODULE')
    if fake:  # test-only backend, used by the sandbox test suite
        import importlib.util
        spec = importlib.util.spec_from_file_location('atspi_fake', fake)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        backend = mod.FakeBackend(os.environ.get('LB_ATSPI_FAKE_TREE'))
    else:
        try:
            backend = RealBackend()
        except Exception as e:
            sys.stdout.write(json.dumps({'id': None, 'ok': False, 'error': 'DESKTOP_UNAVAILABLE: ' + short(str(e), 200)}) + '\n')
            sys.stdout.flush()
            return 1
    serve(Core(backend))
    return 0


if __name__ == '__main__':
    sys.exit(main())
