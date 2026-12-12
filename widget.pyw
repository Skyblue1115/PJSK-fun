"""PJSK.fun desktop widget: the game card alone in a frameless window you can drag anywhere.

Right-click the widget for its settings (version, resize, always on top, side bars, close).
Needs Python 3 and pywebview (pip install pywebview); widget.bat runs this after downloading any
missing songs. Uses the same game server as start.bat: if it's already running it's shared,
otherwise it's started in the background and stops by itself once the widget is closed.
"""
import json
import os
import subprocess
import sys
import time
import urllib.request

import webview


_dlls = {}


def _win(name):
    """Our own handle on a Windows DLL: the argument types we set on its functions don't change
    them for pywebview, which calls the same functions with other arguments."""
    import ctypes
    if name not in _dlls:
        _dlls[name] = ctypes.WinDLL(name)
    return _dlls[name]

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8765
URL = f"http://localhost:{PORT}"
DATA = os.path.join(ROOT, ".widget-data")  # the widget's own browser storage (stats, settings)
STATE = os.path.join(DATA, "window.json")  # where the window was last left


def server_alive():
    try:
        with urllib.request.urlopen(URL + "/__ping", timeout=1) as r:
            return r.status == 204
    except Exception:
        return False


def ensure_server():
    if server_alive():
        return True
    py = sys.executable
    if py.lower().endswith("pythonw.exe"):  # the server needs no window either way
        py = py[:-len("pythonw.exe")] + "python.exe"
    subprocess.Popen([py, "server.py", str(PORT), "--no-browser"], cwd=ROOT,
                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        if server_alive():
            return True
        time.sleep(0.2)
    return False


def load_state():
    try:
        with open(STATE, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


class Api:
    """Called from widget.js (window.pywebview.api.*).

    Window changes are posted to the window's own UI thread and not waited for (BeginInvoke):
    changing a window from another thread, or waiting for the UI thread while it waits for
    Python, locks the widget up. Sizes and positions are in screen pixels.
    """

    def __init__(self):
        self._window = None
        self._b = None  # last bounds set: [x, y, w, h]
        self._bd = None  # Glass skin's backdrop window (see set_backdrop)
        self._bd_box = None
        self._text = None    # Glass skin: the letters' shapes (see set_text_mask), added to every shape
        self._shapes = []
        import threading
        self._shape_lock = threading.Lock()  # page calls come in on several threads

    def _form(self):
        return self._window.native

    def _ui(self, fn):
        from System import Action  # pythonnet, installed with pywebview
        self._form().BeginInvoke(Action(fn))

    def log(self, *msg):  # widget.js reports problems here (shown when run with python, not pythonw)
        print("[widget]", *msg, flush=True)

    def geom(self):
        if self._b is None:
            f = self._form()
            self._b = [f.Left, f.Top, f.Width, f.Height]
        x, y, w, h = self._b
        return {"x": x, "y": y, "w": w, "h": h}

    def dpi_scale(self):
        """Windows display scaling for the widget's screen (1.5 at 150%)."""
        import ctypes
        try:
            return _win("user32").GetDpiForWindow(ctypes.c_void_p(self._form().Handle.ToInt64())) / 96
        except Exception:
            return None

    def cursor(self):
        """The mouse position on screen, in the same pixels as the window's position."""
        import ctypes
        from ctypes import wintypes
        pt = wintypes.POINT()
        _win("user32").GetCursorPos(ctypes.byref(pt))
        return [pt.x, pt.y]

    def drag_window(self):
        """Move the window with the mouse until the left button is let go. Done here rather than
        from the page, so the window follows the cursor exactly at any widget size."""
        import ctypes
        from System.Drawing import Point
        user = _win("user32")
        x0, y0 = self.cursor()
        g = self.geom()
        last = None
        button = 0x02 if user.GetSystemMetrics(23) else 0x01  # the physical button that is "left" (swapped for left-handed mice)
        while user.GetAsyncKeyState(button) & 0x8000:  # still held down
            x, y = self.cursor()
            pos = (g["x"] + x - x0, g["y"] + y - y0)
            if pos != last:
                last = pos
                self._b[0], self._b[1] = pos
                self._ui(lambda p=pos: setattr(self._form(), "Location", Point(*p)))
            time.sleep(0.008)
        self.save()

    def saved_pos(self):
        st = load_state()
        return st if "x" in st and "y" in st else None

    def move(self, x, y):
        g = self.geom()
        self.set_bounds(x, y, g["w"], g["h"])

    def set_bounds(self, x, y, w, h):
        b = [int(x), int(y), max(80, int(w)), max(80, int(h))]
        self._b = b
        self._ui(lambda: self._form().SetBounds(*b))

    def set_on_top(self, on):
        def apply():
            self._form().TopMost = bool(on)
            self._backdrop_follow()
        self._ui(apply)

    def show(self):
        pass  # the window shows itself once the page has loaded

    def set_shape(self, shapes):
        """Cut the window down to just these shapes (the card, the side bars that are showing,
        the menu): everywhere else the window doesn't exist, so the desktop shows through and
        clicks go to whatever is behind. Each shape is [x, y, w, h, corner radius] in screen
        pixels from the window's top-left, optionally followed by a kind and a thickness:
        "ring" (just the rounded rectangle's edge, that thick), "e" (a circle/ellipse in the box)
        or "ering" (a circle's edge band: a disc with a hole in the middle)."""
        with self._shape_lock:
            self._set_shape(shapes)

    def _set_shape(self, shapes):
        import ctypes
        gdi, user = _win("gdi32"), _win("user32")
        self._shapes = shapes
        rgn = gdi.CreateRectRgn(0, 0, 0, 0)
        if self._text:
            gdi.CombineRgn.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int]
            gdi.CombineRgn(rgn, self._text, None, 5)  # 5: RGN_COPY

        def area(kind, x, y, w, h, r):
            if kind in ("e", "ering"):
                return gdi.CreateEllipticRgn(x, y, x + w + 1, y + h + 1)
            return gdi.CreateRoundRectRgn(x, y, x + w + 1, y + h + 1, 2 * r, 2 * r)

        for shape in shapes:
            clip = None  # ..., "clip", x, y, w, h: only the part inside that box shows
            if "clip" in shape:
                i = shape.index("clip")
                shape, clip = shape[:i], [int(round(v)) for v in shape[i + 1:i + 5]]
            x, y, w, h, r = (int(round(v)) for v in shape[:5])
            kind = shape[5] if len(shape) > 5 else ""
            if w <= 0 or h <= 0:
                continue
            part = area(kind, x, y, w, h, r)
            if kind in ("ring", "ering"):  # cut the middle out, leaving the edge
                t = max(1, int(round(shape[6])))
                if w > 2 * t and h > 2 * t:
                    hole = area(kind, x + t, y + t, w - 2 * t, h - 2 * t, max(0, r - t))
                    gdi.CombineRgn(part, part, hole, 4)  # 4: RGN_DIFF
                    gdi.DeleteObject(hole)
            if clip:
                box = gdi.CreateRectRgn(clip[0], clip[1], clip[0] + clip[2], clip[1] + clip[3])
                gdi.CombineRgn(part, part, box, 1)  # 1: RGN_AND
                gdi.DeleteObject(box)
            gdi.CombineRgn(rgn, rgn, part, 2)  # 2: RGN_OR
            gdi.DeleteObject(part)
        hwnd = self._form().Handle.ToInt64()
        user.SetWindowRgn.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_bool]
        self._ui(lambda: user.SetWindowRgn(hwnd, rgn, True))  # Windows owns rgn from here on

    def set_text_mask(self, runs):
        """Glass skin: the letters' own shapes, as a flat list of x, y, w, h rectangles in screen
        pixels from the window's top-left, so text shows with no background box behind it."""
        with self._shape_lock:
            self._set_text_mask(runs)

    def _set_text_mask(self, runs):
        import ctypes
        import struct
        gdi = _win("gdi32")
        old, self._text = self._text, None
        n = len(runs) // 4
        if n:
            xs, ys = runs[0::4], runs[1::4]
            right = max(runs[i] + runs[i + 2] for i in range(0, 4 * n, 4))
            bottom = max(runs[i + 1] + runs[i + 3] for i in range(0, 4 * n, 4))
            rects = b"".join(struct.pack("4l", runs[i], runs[i + 1], runs[i] + runs[i + 2], runs[i + 1] + runs[i + 3])
                             for i in range(0, 4 * n, 4))
            data = struct.pack("LLLL4l", 32, 1, n, len(rects), min(xs), min(ys), right, bottom) + rects
            gdi.ExtCreateRegion.restype = ctypes.c_void_p
            gdi.ExtCreateRegion.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_char_p]
            self._text = gdi.ExtCreateRegion(None, len(data), data) or None
        if old:
            gdi.DeleteObject(ctypes.c_void_p(old))
        self._set_shape(self._shapes)

    def set_backdrop(self, box):
        """Glass skin: a white, half see-through window in the card's shape, kept right behind the
        widget (the widget's own window can only show a pixel fully or not at all). box is
        [x, y, w, h, corner radius] in screen pixels from the widget window's top-left, or None."""
        self._bd_box = box
        self._ui(self._backdrop)

    def _backdrop(self):  # UI thread
        import ctypes
        from System import IntPtr
        from System.Drawing import Color, Region
        from System.Windows.Forms import Form, FormBorderStyle, FormStartPosition
        f, box = self._form(), self._bd_box
        if not box:
            if self._bd is not None:  # shown with SetWindowPos (never activated), so hidden the same way
                _win("user32").ShowWindow(ctypes.c_void_p(self._bd.Handle.ToInt64()), 0)
            return
        if self._bd is None:
            bd = Form()
            bd.FormBorderStyle = getattr(FormBorderStyle, "None")
            bd.ShowInTaskbar = False
            bd.StartPosition = FormStartPosition.Manual
            bd.BackColor = Color.White
            bd.Opacity = 0.5
            user = _win("user32")
            user.GetWindowLongPtrW.restype = ctypes.c_ssize_t
            user.SetWindowLongPtrW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_ssize_t]
            h = ctypes.c_void_p(bd.Handle.ToInt64())
            # never takes focus or shows in Alt+Tab: clicking it must not lift it above the widget
            user.SetWindowLongPtrW(h, -20, user.GetWindowLongPtrW(h, -20) | 0x08000000 | 0x80)
            bd.MouseDown += self._backdrop_mouse
            # a click lifts it over the widget (then the right-click menu sits under it and can't be
            # clicked): put it back under the widget once Windows is done with the click
            for ev in (bd.MouseDown, bd.MouseUp, bd.Activated):
                ev += lambda s, e: self._ui(self._backdrop_follow)
            f.LocationChanged += lambda s, e: self._backdrop_follow()
            f.Activated += lambda s, e: self._backdrop_follow()
            f.FormClosed += lambda s, e: bd.Close()
            self._bd = bd
        bd = self._bd
        x, y, w, h, r = (int(round(v)) for v in box)
        bd.SetBounds(f.Left + x, f.Top + y, max(1, w), max(1, h))
        gdi = _win("gdi32")
        rgn = gdi.CreateRoundRectRgn(0, 0, w + 1, h + 1, 2 * r, 2 * r)
        bd.Region = Region.FromHrgn(IntPtr(rgn))
        gdi.DeleteObject(rgn)
        self._backdrop_follow()

    def _backdrop_follow(self):  # UI thread: same place as the card, just under the widget
        import ctypes
        bd, f, box = self._bd, self._form(), self._bd_box
        if bd is None or not box:
            return
        user = _win("user32")
        user.SetWindowPos.argtypes = [ctypes.c_void_p, ctypes.c_void_p] + [ctypes.c_int] * 4 + [ctypes.c_uint]
        x, y = f.Left + int(round(box[0])), f.Top + int(round(box[1]))
        if bd.TopMost != f.TopMost:
            bd.TopMost = f.TopMost
        # 0x10 no activate, 0x40 show: right after the widget in the stacking order (topmost along with it)
        user.SetWindowPos(ctypes.c_void_p(bd.Handle.ToInt64()), ctypes.c_void_p(f.Handle.ToInt64()), x, y, 0, 0, 0x10 | 0x40 | 0x01)

    def _backdrop_mouse(self, sender, e):
        """The see-through middle of the card works like the rest of it: drag to move, right-click
        for the menu."""
        import threading
        from System.Windows.Forms import MouseButtons
        if e.Button == MouseButtons.Left:
            threading.Thread(target=self.drag_window, daemon=True).start()
        elif e.Button == MouseButtons.Right:
            f, bd = self._form(), self._bd
            px, py = bd.Left + e.X - f.Left, bd.Top + e.Y - f.Top
            f.Activate()  # the menu is in the widget: it must take the next click, not spend it on waking up
            threading.Thread(target=lambda: self._window.evaluate_js(f"window.__wMenu && __wMenu({px}, {py})"), daemon=True).start()

    def hide_until_shaped(self):
        """Before the page has drawn anything, show nothing (not a blank white rectangle)."""
        self.set_shape([])

    def to_front(self):
        def apply():
            f = self._form()
            f.Activate()
            f.BringToFront()
        self._ui(apply)

    def set_zoom(self, z):
        """Zoom the page like Ctrl+/- in a browser, so the card keeps its normal layout at any size.
        Returns True, or False if this WebView2 doesn't allow it (widget.js then uses CSS zoom)."""
        try:
            view = self._form().browser.webview
            self._ui(lambda: setattr(view, "ZoomFactor", float(z)))
            return True
        except Exception:
            return False

    def save(self):
        """Remember where the window is, so it opens there next time."""
        try:
            os.makedirs(DATA, exist_ok=True)
            with open(STATE, "w", encoding="utf-8") as f:
                json.dump(self.geom(), f)
        except Exception:
            pass

    def close(self):
        self.save()
        self._window.destroy()


def main():
    if not ensure_server():
        webview.create_window("PJSK.fun", html="<p style='font-family:sans-serif'>Couldn't start the game server "
                              "(server.py). Is port 8765 used by another program?</p>", width=420, height=160)
        webview.start()
        return
    api = Api()
    win = webview.create_window(
        "PJSK.fun", f"{URL}/widget.html?v={int(time.time())}", js_api=api,  # ?v=: never a cached copy
        width=560, height=480,  # widget.js sizes and places it once the page has loaded
        frameless=True, easy_drag=False, resizable=False,
        background_color="#000000", shadow=False,
    )
    api._window = win  # private (_): pywebview would otherwise crawl the whole window object
    win.events.closing += api.save
    win.events.shown += api.hide_until_shaped
    webview.start(private_mode=False, storage_path=DATA)


if __name__ == "__main__":
    main()
