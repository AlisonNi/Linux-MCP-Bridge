#!/usr/bin/python3
# Read-only AT-SPI probe for the board desktop. Run with the SYSTEM python (not conda):
#   /usr/bin/python3 scripts/atspi-probe.py            summary of accessible applications
#   /usr/bin/python3 scripts/atspi-probe.py --tree N   also print the first N nodes of the largest application
# It never performs actions, never changes settings and never reads text contents of editable fields.
# Names are truncated to 40 characters; review the output before pasting it anywhere.
import os, sys, time, glob, collections

os.environ.setdefault('DBUS_SESSION_BUS_ADDRESS', 'unix:path=/run/user/%d/bus' % os.getuid())
if 'DISPLAY' not in os.environ:
    xs = sorted(glob.glob('/tmp/.X11-unix/X*'))
    if xs:
        os.environ['DISPLAY'] = ':' + xs[0].rsplit('X', 1)[1]

def short(s, n=40):
    s = (s or '').replace('\n', ' ')
    return s if len(s) <= n else s[:n - 1] + '~'

print('env DISPLAY=%s bus=%s python=%s' % (os.environ.get('DISPLAY'), os.environ['DBUS_SESSION_BUS_ADDRESS'], sys.version.split()[0]))
try:
    import gi
    gi.require_version('Atspi', '2.0')
    from gi.repository import Atspi, Gio, GLib
except Exception as e:
    print('IMPORT_FAILED %s: %s' % (type(e).__name__, e)); sys.exit(1)

# Accessibility status flags (read only).
try:
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    for prop in ('IsEnabled', 'ScreenReaderEnabled'):
        v = bus.call_sync('org.a11y.Bus', '/org/a11y/bus', 'org.freedesktop.DBus.Properties', 'Get',
                          GLib.Variant('(ss)', ('org.a11y.Status', prop)), None, Gio.DBusCallFlags.NONE, 3000, None)
        print('a11y.Status.%s=%s' % (prop, v.unpack()[0]))
    addr = bus.call_sync('org.a11y.Bus', '/org/a11y/bus', 'org.a11y.Bus', 'GetAddress', None, None, Gio.DBusCallFlags.NONE, 3000, None)
    print('a11y bus address found: %s' % bool(addr.unpack()[0]))
except Exception as e:
    print('A11Y_STATUS_UNAVAILABLE %s' % short(str(e), 120))
try:
    s = Gio.Settings.new('org.gnome.desktop.interface')
    print('gsettings toolkit-accessibility=%s' % s.get_boolean('toolkit-accessibility'))
except Exception as e:
    print('GSETTINGS_UNAVAILABLE %s' % short(str(e), 80))

Atspi.init()
try:
    Atspi.set_timeout(2000, 5000)
except Exception:
    pass
MAX_NODES, MAX_DEPTH, DEADLINE_S = 3000, 12, 8.0

def walk(root, collect=None):
    roles, count, actionable, with_extents, stack = collections.Counter(), 0, 0, 0, [(root, 0)]
    start = time.time(); truncated = False
    while stack:
        node, depth = stack.pop()
        if count >= MAX_NODES or time.time() - start > DEADLINE_S:
            truncated = True; break
        count += 1
        try:
            role = node.get_role_name()
        except Exception:
            role = '?'
        roles[role] += 1
        try:
            if node.get_action_iface() is not None and node.get_n_actions() > 0:
                actionable += 1
        except Exception:
            pass
        try:
            comp = node.get_component_iface()
            if comp is not None:
                ext = comp.get_extents(Atspi.CoordType.SCREEN)
                if ext.width > 0 and ext.height > 0:
                    with_extents += 1
        except Exception:
            pass
        if collect is not None and len(collect) < collect_limit:
            try:
                name = node.get_name()
            except Exception:
                name = ''
            collect.append('%s%s "%s"' % ('  ' * depth, role, short(name)))
        if depth < MAX_DEPTH:
            try:
                n = node.get_child_count()
            except Exception:
                n = 0
            for i in range(min(n, 200) - 1, -1, -1):
                try:
                    c = node.get_child_at_index(i)
                    if c is not None:
                        stack.append((c, depth + 1))
                except Exception:
                    pass
    return count, roles, actionable, with_extents, truncated, time.time() - start

collect_limit = 0
if '--tree' in sys.argv:
    try:
        collect_limit = max(1, min(300, int(sys.argv[sys.argv.index('--tree') + 1])))
    except Exception:
        collect_limit = 80

desktop = Atspi.get_desktop(0)
n_apps = desktop.get_child_count()
print('desktop applications registered: %d' % n_apps)
results = []
for i in range(n_apps):
    try:
        app = desktop.get_child_at_index(i)
        if app is None:
            continue
        name = app.get_name()
        try:
            pid = app.get_process_id()
        except Exception:
            pid = -1
        try:
            toolkit = app.get_toolkit_name()
        except Exception:
            toolkit = '?'
        count, roles, actionable, with_extents, truncated, secs = walk(app)
        results.append((count, name, pid, toolkit, app))
        top = ', '.join('%s:%d' % kv for kv in roles.most_common(5))
        print('APP %-28s pid=%-6s toolkit=%-8s windows=%-3d nodes=%-5d%s actionable=%-4d on-screen=%-4d %.1fs  [%s]' % (
            short(name, 28), pid, short(toolkit, 8), app.get_child_count(), count, '+' if truncated else ' ', actionable, with_extents, secs, top))
    except Exception as e:
        print('APP_ERROR index %d: %s' % (i, short(str(e), 100)))

if collect_limit and results:
    results.sort(key=lambda r: -r[0])
    lines = []
    walk(results[0][4], lines)
    print('--- first %d nodes of %s ---' % (len(lines), short(results[0][1])))
    for l in lines:
        print(l)
print('PROBE_DONE (read-only; no actions performed)')
