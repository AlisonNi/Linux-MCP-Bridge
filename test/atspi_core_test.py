# Pure-python tests for the AT-SPI helper core (no gi needed). Run: python3 test/atspi_core_test.py
import base64, io, json, os, sys, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'src'))
import atspi_helper as H
from atspi_fake import FakeBackend


class CoreTest(unittest.TestCase):
    def setUp(self):
        self.b = FakeBackend()
        self.c = H.Core(self.b)
        wins = self.c.list_windows()['windows']
        self.wins = {w['app']: w for w in wins}
        self.w = self.wins['gedit']['windowRef']

    def el(self, **q):
        return self.c.find(self.w, **q)['elements']

    def test_list_windows_merges_x11_and_atspi(self):
        self.assertEqual(sorted(self.wins), ['Chromium', 'gedit', 'nautilus'])
        g = self.wins['gedit']
        self.assertEqual((g['pid'], g['windowId'], g['active'], g['accessible']), (4242, str(0x3000001), True, True))
        self.assertEqual(g['bounds']['width'], 800)
        c = self.wins['Chromium']
        self.assertEqual((c['windowRef'], c['accessible']), (None, False))
        self.b.x_broken = True
        r = self.c.list_windows()
        self.assertTrue(r['x11'].startswith('unavailable'))
        self.assertEqual(sorted(w['app'] for w in r['windows']), ['gedit', 'nautilus'])
        self.assertTrue(all(w['windowId'] is None for w in r['windows']))

    def test_refs_are_stable(self):
        again = {w['app']: w['windowRef'] for w in self.c.list_windows()['windows']}
        self.assertEqual(again['gedit'], self.w)

    def test_dump_depth_nodes_and_password_text_hidden(self):
        d = self.c.dump(self.w, maxDepth=1)
        self.assertEqual(d['nodes'][0]['depth'], 0)
        self.assertEqual(max(n['depth'] for n in d['nodes']), 1)
        pw = [n for n in d['nodes'] if n['role'] == 'password text'][0]
        self.assertTrue(pw['password'])
        self.assertNotIn('text', pw)
        self.assertNotIn('hunter2', json.dumps(d))
        t = [n for n in d['nodes'] if n['role'] == 'text'][0]
        self.assertEqual(t['text'], 'hello')
        d2 = self.c.dump(self.w, maxDepth=12, maxNodes=3)
        self.assertEqual(len(d2['nodes']), 3)
        self.assertTrue(d2['truncated'])

    def test_find(self):
        self.assertEqual([e['name'] for e in self.el(role='push button')], ['Save', 'Greyed', 'Deep Button'])
        self.assertEqual(self.el(nameContains='deep b')[0]['name'], 'Deep Button')
        self.assertEqual(self.el(name='Save', role='push button')[0]['actions'], ['click'])
        with self.assertRaisesRegex(H.HelperError, 'INVALID_QUERY'):
            self.c.find(self.w)

    def test_invoke_default_named_and_disabled(self):
        save = self.el(name='Save')[0]['ref']
        r = self.c.invoke(self.w, save)
        self.assertEqual((r['action'], r['performed']), ('click', True))
        wrap = self.el(name='Wrap')[0]['ref']
        self.c.invoke(self.w, wrap, 'Toggle')
        self.assertIn('checked', self.el(name='Wrap')[0]['states'])
        with self.assertRaisesRegex(H.HelperError, 'NO_ACTION: available actions: toggle'):
            self.c.invoke(self.w, wrap, 'click')
        with self.assertRaisesRegex(H.HelperError, 'DISABLED'):
            self.c.invoke(self.w, self.el(name='Greyed')[0]['ref'])
        with self.assertRaisesRegex(H.HelperError, 'NO_ACTION'):
            self.c.invoke(self.w, self.el(role='label')[0]['ref'])

    def test_set_and_read_text(self):
        t = self.el(role='text')[0]['ref']
        self.assertEqual(self.c.set_value(self.w, t, 'LocalBridge 测试')['length'], 14)
        r = self.c.read_text(self.w, t)
        self.assertEqual((r['text'], r['truncated']), ('LocalBridge 测试', False))
        self.assertEqual(self.c.read_text(self.w, t, maxChars=5)['text'], 'Local')
        self.assertTrue(self.c.read_text(self.w, t, maxChars=5)['truncated'])
        with self.assertRaisesRegex(H.HelperError, 'NOT_EDITABLE'):
            self.c.set_value(self.w, self.el(role='label')[0]['ref'], 'x')
        with self.assertRaisesRegex(H.HelperError, 'INVALID_VALUE'):
            self.c.set_value(self.w, t, 'x' * (H.MAX_SET + 1))
        self.assertEqual(self.c.read_text(self.w, self.el(name='Save')[0]['ref'])['source'], 'name')

    def test_password_refused(self):
        pw = self.el(role='password text')[0]['ref']
        with self.assertRaisesRegex(H.HelperError, 'PASSWORD_FIELD'):
            self.c.read_text(self.w, pw)
        with self.assertRaisesRegex(H.HelperError, 'PASSWORD_FIELD'):
            self.c.set_value(self.w, pw, 'x')

    def test_stale_and_lease_scope(self):
        save_node = self.b.roots[0].children[0].children[0]
        save = self.el(name='Save')[0]['ref']
        save_node.pid = 9999
        with self.assertRaisesRegex(H.HelperError, 'STALE_REF'):
            self.c.invoke(self.w, save)
        save_node.pid = 4242
        save = self.el(name='Save')[0]['ref']
        save_node.dead = True
        with self.assertRaisesRegex(H.HelperError, 'STALE_REF'):
            self.c.focus(self.w, save)
        naut = self.wins['nautilus']['windowRef']
        back = self.c.find(naut, name='Back')['elements'][0]['ref']
        with self.assertRaisesRegex(H.HelperError, 'OUTSIDE_LEASE'):
            self.c.invoke(self.w, back)
        with self.assertRaisesRegex(H.HelperError, 'OUTSIDE_LEASE'):
            self.c.dump(self.w, ref=naut)
        with self.assertRaisesRegex(H.HelperError, 'STALE_REF'):
            self.c.invoke(self.w, 123456)
        with self.assertRaisesRegex(H.HelperError, 'STALE_REF'):
            self.c.invoke(self.w, 'abc')

    def test_reset_invalidates(self):
        save = self.el(name='Save')[0]['ref']
        self.c.reset()
        with self.assertRaisesRegex(H.HelperError, 'STALE_REF'):
            self.c.invoke(self.w, save)

    def test_ref_cap(self):
        old = H.MAX_REFS
        H.MAX_REFS = 8
        try:
            self.c.dump(self.w, maxDepth=12)
            self.assertLessEqual(len(self.c.refs), 8)
            self.assertEqual(len(self.c.refs), len(self.c.index))
        finally:
            H.MAX_REFS = old

    def test_serve_protocol(self):
        reqs = [{'id': 1, 'op': 'ping'}, {'id': 2, 'op': 'list_windows'}, {'id': 3, 'op': 'nope'},
                {'id': 4, 'op': 'notify', 'args': {'summary': 'LocalBridge', 'body': 'b'}}]
        inp = io.StringIO('\n'.join(json.dumps(r) for r in reqs) + '\nnot json\n\n')
        out = io.StringIO()
        H.serve(H.Core(FakeBackend()), inp, out)
        res = [json.loads(l) for l in out.getvalue().splitlines()]
        self.assertEqual(len(res), 5)
        self.assertEqual((res[0]['id'], res[0]['ok'], res[0]['result']['helper']), (1, True, 'desktop'))
        self.assertEqual(len(res[1]['result']['windows']), 3)
        self.assertEqual((res[2]['ok'], res[2]['error']), (False, 'UNKNOWN_OP'))
        self.assertTrue(res[3]['result']['shown'])
        self.assertTrue(res[4]['error'].startswith('DESKTOP_ERROR: JSONDecodeError'))


class X11Test(unittest.TestCase):
    def setUp(self):
        self.b = FakeBackend()
        self.c = H.Core(self.b, sleep=lambda s: None)
        self.g = 0x3000001

    def shot(self, xid=None):
        return self.c.screenshot(xid or self.g, 4242 if (xid or self.g) == self.g else 5151)

    def test_acquire_info_both_directions(self):
        wins = {w['app']: w for w in self.c.list_windows()['windows']}
        a = self.c.acquire_info(windowRef=wins['gedit']['windowRef'])
        self.assertEqual((a['windowId'], a['pid']), (str(self.g), 4242))
        b = self.c.acquire_info(windowId=str(self.g))
        self.assertEqual(b['windowRef'], wins['gedit']['windowRef'])
        c = self.c.acquire_info(windowId=str(0x3400001))
        self.assertEqual((c['windowRef'], c['pid']), (None, 7777))
        with self.assertRaisesRegex(H.HelperError, 'TARGET_CHANGED'):
            self.c.acquire_info(windowId='12345')
        with self.assertRaisesRegex(H.HelperError, 'INVALID_WINDOW'):
            self.c.acquire_info()
        save = self.c.find(wins['gedit']['windowRef'], name='Save')['elements'][0]['ref']
        with self.assertRaisesRegex(H.HelperError, 'INVALID_WINDOW'):
            self.c.acquire_info(windowRef=save)

    def test_activate(self):
        self.assertEqual(self.c.activate(0x3200001), {'activated': True})
        self.assertEqual(self.b.x_active(), 0x3200001)
        self.b.activatable = False
        self.assertEqual(self.c.activate(self.g, waitMs=0), {'activated': False})

    def test_screenshot_clips_and_encodes(self):
        r = self.shot()
        self.assertEqual((r['width'], r['height'], r['mimeType']), (800, 560, 'image/png'))
        self.assertTrue(base64.b64decode(r['image']).startswith(b'\x89PNG'))
        self.b.xwins[2]['rect'] = {'x': 900, 'y': 0, 'width': 400, 'height': 700}
        self.b.active = 0x3400001
        r = self.c.screenshot(0x3400001, 7777, 'jpeg')
        self.assertEqual((r['width'], r['height'], r['screenBounds']['x'], r['mimeType']), (124, 600, 900, 'image/jpeg'))

    def test_guards(self):
        with self.assertRaisesRegex(H.HelperError, 'TARGET_CHANGED'):
            self.c.screenshot(self.g, 9999)
        with self.assertRaisesRegex(H.HelperError, 'TARGET_CHANGED'):
            self.c.screenshot(0x999, 4242)
        self.b.active = 0x3200001
        with self.assertRaisesRegex(H.HelperError, 'FOCUS_LOST'):
            self.c.screenshot(self.g, 4242)
        with self.assertRaisesRegex(H.HelperError, 'FOCUS_LOST'):
            self.c.type_text(self.g, 4242, 'x')
        with self.assertRaisesRegex(H.HelperError, 'FOCUS_LOST'):
            self.c.press_keys(self.g, 4242, ['ENTER'])
        self.assertFalse([e for e in self.b.events if e[0] in ('mouse', 'key', 'type')])

    def test_coordinates_need_fresh_screenshot(self):
        with self.assertRaisesRegex(H.HelperError, 'NO_SCREENSHOT'):
            self.c.click(self.g, 4242, 5, 5)
        self.shot()
        self.c.click(self.g, 4242, 5, 7)
        self.assertEqual(self.b.events[-1], ('mouse', 15, 27, 'b1c'))
        with self.assertRaisesRegex(H.HelperError, 'OUT_OF_BOUNDS'):
            self.c.click(self.g, 4242, 800, 0)
        self.b.xwins[0]['rect']['x'] = 50
        with self.assertRaisesRegex(H.HelperError, 'GEOMETRY_CHANGED'):
            self.c.move(self.g, 4242, 1, 1)
        self.shot()
        self.c.move(self.g, 4242, 1, 1)
        self.assertEqual(self.b.events[-1], ('mouse', 51, 21, 'abs'))

    def test_click_variants_scroll_drag(self):
        self.shot()
        self.c.click(self.g, 4242, 1, 1, 'left', 2)
        self.assertEqual(self.b.events[-1][3], 'b1d')
        self.c.click(self.g, 4242, 1, 1, 'right', 2)
        self.assertEqual([e[3] for e in self.b.events[-2:]], ['b3c', 'b3c'])
        n = len(self.b.events)
        self.assertEqual(self.c.scroll(self.g, 4242, 10, 10, -3)['scrolled'], -3)
        self.assertEqual([e[3] for e in self.b.events[n:]], ['abs', 'b5c', 'b5c', 'b5c'])
        n = len(self.b.events)
        self.c.drag(self.g, 4242, 0, 0, 100, 50, 300)
        ev = [e[3] for e in self.b.events[n:]]
        self.assertEqual((ev[0], ev[1], ev[-1]), ('abs', 'b1p', 'b1r'))
        self.assertEqual(self.b.events[-1][1:3], (110, 70))

    def test_drag_always_releases(self):
        self.shot()
        orig = self.b.mouse
        def flaky(x, y, ev):
            orig(x, y, ev)
            if ev == 'abs' and len([e for e in self.b.events if e[3:] == ('abs',)]) == 4:
                self.b.active = 0x3200001
        self.b.mouse = flaky
        with self.assertRaisesRegex(H.HelperError, 'FOCUS_LOST'):
            self.c.drag(self.g, 4242, 0, 0, 200, 0, 1000)
        self.assertEqual(self.b.events[-1][3], 'b1r')

    def test_type_text_and_keys(self):
        self.assertEqual(self.c.type_text(self.g, 4242, '中文 ok')['typed'], 5)
        self.assertEqual(''.join(e[1] for e in self.b.events if e[0] == 'type'), '中文 ok')
        with self.assertRaisesRegex(H.HelperError, 'INVALID_VALUE'):
            self.c.type_text(self.g, 4242, 'x' * 201)
        n = len(self.b.events)
        self.c.press_keys(self.g, 4242, ['CTRL', 'A'])
        self.assertEqual(self.b.events[n:], [('key', 37, True), ('key', 38, True), ('key', 38, False), ('key', 37, False)])
        with self.assertRaisesRegex(H.HelperError, 'INVALID_KEYS'):
            self.c.press_keys(self.g, 4242, ['CTRL', 'WIN'])
        n = len(self.b.events)
        with self.assertRaisesRegex(H.HelperError, 'KEY_UNAVAILABLE'):
            self.c.press_keys(self.g, 4242, ['CTRL', 'Z'])
        self.assertEqual(self.b.events[n:], [])

    def test_keys_released_on_error(self):
        orig = self.b.key_event
        def failing(code, down):
            if code == 38 and down:
                raise RuntimeError('synth failed')
            orig(code, down)
        self.b.key_event = failing
        with self.assertRaises(RuntimeError):
            self.c.press_keys(self.g, 4242, ['CTRL', 'A'])
        self.assertEqual(self.b.events[-2:], [('key', 37, True), ('key', 37, False)])

    def test_typing_stops_on_focus_change(self):
        orig = self.b.type_char
        def t(ch):
            orig(ch)
            if len([e for e in self.b.events if e[0] == 'type']) == 25:
                self.b.active = 0x3200001
        self.b.type_char = t
        with self.assertRaisesRegex(H.HelperError, 'FOCUS_LOST.*40 of 60'):
            self.c.type_text(self.g, 4242, 'y' * 60)

    def test_wait_window(self):
        t = [0.0]
        c = H.Core(self.b, sleep=lambda s: t.__setitem__(0, t[0] + s), clock=lambda: t[0])
        self.assertEqual(c.wait_window('Home', 5151)['windowId'], str(0x3200001))
        with self.assertRaisesRegex(H.HelperError, 'WAIT_TIMEOUT'):
            c.wait_window('Save As', 4242, 500)
        self.b.xwins.append(dict(self.b.xwins[1], xid=0x3200002))
        with self.assertRaisesRegex(H.HelperError, 'AMBIGUOUS'):
            c.wait_window('Home', 5151)

    def test_showing_only(self):
        w = {x['app']: x for x in self.c.list_windows()['windows']}['gedit']['windowRef']
        full = self.c.dump(w, maxDepth=12)['nodes']
        vis = self.c.dump(w, maxDepth=12, showingOnly=True)['nodes']
        self.assertLess(len(vis), len(full))
        self.assertTrue(all('showing' in n.get('states', []) for n in vis[1:]))
        self.assertEqual([e['name'] for e in self.c.find(w, role='push button', showingOnly=True)['elements']], ['Save', 'Greyed'])
        hidden = [n for n in full if 'showing' not in n.get('states', [])]
        self.assertTrue(hidden and all('bounds' not in n for n in hidden))



class LockTest(unittest.TestCase):
    def setUp(self):
        self.b = FakeBackend()
        self.c = H.Core(self.b, sleep=lambda s: None)
        self.g = 0x3000001

    def test_locked_refuses_screen_and_input_but_not_elements(self):
        self.assertIs(self.c.list_windows()['screenLocked'], False)
        self.c.screenshot(self.g, 4242)
        self.b.locked = True
        self.assertIs(self.c.list_windows()['screenLocked'], True)
        n = len(self.b.events)
        for f in (lambda: self.c.screenshot(self.g, 4242), lambda: self.c.click(self.g, 4242, 5, 5),
                  lambda: self.c.move(self.g, 4242, 5, 5), lambda: self.c.scroll(self.g, 4242, 5, 5, 1),
                  lambda: self.c.drag(self.g, 4242, 0, 0, 9, 9), lambda: self.c.type_text(self.g, 4242, 'abc'),
                  lambda: self.c.press_keys(self.g, 4242, ['ENTER'])):
            with self.assertRaisesRegex(H.HelperError, '^SCREEN_LOCKED'):
                f()
        self.assertEqual(self.b.events[n:], [])
        self.assertEqual(self.c.activate(self.g), {'activated': False, 'screenLocked': True})
        self.assertFalse([e for e in self.b.events if e[0] == 'activate'])
        w = {x['app']: x for x in self.c.list_windows()['windows']}['gedit']['windowRef']
        t = self.c.find(w, role='text')['elements'][0]['ref']
        self.assertEqual(self.c.read_text(w, t)['text'], 'hello')
        self.b.locked = False
        self.c.screenshot(self.g, 4242)
        self.c.click(self.g, 4242, 5, 5)

    def test_query_error_counts_as_locked_and_missing_service_is_unknown(self):
        self.b.locked = 'error'
        self.assertIs(self.c.list_windows()['screenLocked'], True)
        with self.assertRaisesRegex(H.HelperError, '^SCREEN_LOCKED'):
            self.c.type_text(self.g, 4242, 'x')
        self.b.locked = None
        self.assertIsNone(self.c.list_windows()['screenLocked'])
        self.assertEqual(self.c.type_text(self.g, 4242, 'x')['typed'], 1)
        self.assertEqual(self.c.lock_info(self.g)['screenLocked'], None)

    def test_lock_during_typing_stops_immediately(self):
        orig = self.b.type_char
        def t(ch):
            orig(ch)
            if len([e for e in self.b.events if e[0] == 'type']) == 3:
                self.b.locked = True
        self.b.type_char = t
        with self.assertRaisesRegex(H.HelperError, 'SCREEN_LOCKED.*3 of 10.*NOT typed'):
            self.c.type_text(self.g, 4242, 'abc\ndefghi')
        self.assertEqual(''.join(e[1] for e in self.b.events if e[0] == 'type'), 'abc')

    def test_lock_during_drag_releases_button(self):
        self.c.screenshot(self.g, 4242)
        orig = self.b.mouse
        def m(x, y, ev):
            orig(x, y, ev)
            if ev == 'b1p':
                self.b.locked = True
        self.b.mouse = m
        with self.assertRaisesRegex(H.HelperError, 'SCREEN_LOCKED.*released'):
            self.c.drag(self.g, 4242, 0, 0, 200, 0, 1000)
        self.assertEqual(self.b.events[-1][3], 'b1r')

    def test_system_ui_never_listed_or_acquired(self):
        shell = [r for r in self.b.roots if r.name == 'gnome-shell'][0]
        from atspi_fake import Node
        shell.children.append(Node({'role': 'window', 'name': '', 'states': ['showing'], 'children': [
            {'role': 'password text', 'name': 'Password', 'editable': True, 'states': ['editable', 'showing']},
            {'role': 'push button', 'name': 'Unlock', 'actions': ['click'], 'states': ['enabled', 'sensitive', 'showing']}]}, 900, shell))
        self.b.xwins.append({'xid': 0x5000001, 'pid': 900, 'title': 'Shell dialog', 'wmClass': 'Gnome-shell',
                             'rect': {'x': 0, 'y': 0, 'width': 100, 'height': 100}})
        wins = self.c.list_windows()['windows']
        self.assertFalse([w for w in wins if w['pid'] == 900 or w['app'] == 'gnome-shell'])
        self.assertEqual(sorted(w['app'] for w in wins), ['Chromium', 'gedit', 'nautilus'])
        with self.assertRaisesRegex(H.HelperError, '^SYSTEM_UI'):
            self.c.acquire_info(windowId=str(0x5000001))

    def test_desktop_shortcuts_blocked(self):
        for keys in (['META'], ['META', 'L'], ['META', 'A'], ['CTRL', 'ALT', 'T'], ['CTRL', 'ALT', 'DELETE'], ['ALT', 'CTRL', 'F2'],
                     ['CTRL', 'ALT', 'LEFT'], ['CTRL', 'SHIFT', 'ALT', 'A'], ['ALT', 'TAB'], ['ALT', 'F2'], ['ALT', 'F1'], ['ALT', 'ESC']):
            with self.assertRaisesRegex(H.HelperError, '^HOTKEY_BLOCKED', msg=keys):
                self.c.press_keys(self.g, 4242, keys)
        self.assertFalse([e for e in self.b.events if e[0] == 'key'])
        for keys in (['CTRL', 'A'], ['ALT', 'F4'], ['CTRL', 'SHIFT', 'A'], ['ESC'], ['ALT', 'A'], ['CTRL', 'C'], ['F2'], ['TAB']):
            self.assertTrue(H.blocked_hotkey(keys) is False, keys)
        self.c.press_keys(self.g, 4242, ['CTRL', 'A'])

    def test_forget_shots(self):
        self.c.screenshot(self.g, 4242)
        self.c.click(self.g, 4242, 5, 5)
        self.assertEqual(self.c.forget_shots(), {'forgotten': 1})
        with self.assertRaisesRegex(H.HelperError, '^NO_SCREENSHOT'):
            self.c.click(self.g, 4242, 5, 5)

    def test_protocol_lock_info(self):
        self.b.locked = True
        inp = io.StringIO(json.dumps({'id': 1, 'op': 'lock_info', 'args': {'xid': self.g}}) + '\n' +
                          json.dumps({'id': 2, 'op': 'screenshot', 'args': {'xid': self.g, 'pid': 4242}}) + '\n')
        out = io.StringIO()
        H.serve(self.c, inp, out)
        r = [json.loads(l) for l in out.getvalue().splitlines()]
        self.assertEqual((r[0]['ok'], r[0]['result']['screenLocked'], r[0]['result']['lockService']), (True, True, 'fake'))
        self.assertFalse(r[1]['ok'])
        self.assertTrue(r[1]['error'].startswith('SCREEN_LOCKED'))


if __name__ == '__main__':
    unittest.main(verbosity=1)
