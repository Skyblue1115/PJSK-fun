"""Serves PJSK.fun and exits once every game tab has been closed.

Each open tab keeps one connection to /__live open for as long as it exists, and
says /__bye when it is closed. A close with a bye shuts the server down within a
few seconds. A connection that drops without a bye (the PC slept, the browser put
the tab to sleep, a network hiccup) is given time to reconnect instead, so a
game left open for a long time doesn't lose its server. Any other request from
the page (loading songs, jackets) also counts as the game still being open.
The port is taken exclusively: on Windows two servers could otherwise share it
and silently steal each other's connections. If the game is already running on
the port, this just opens it in the browser again. What happened is written to
server.log, next to this file.
Usage: python server.py [port] [--no-browser]
"""
import http.server
import json
import os
import select
import socket
import sys
import threading
import time
import webbrowser

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
PORT = int(ARGS[0]) if ARGS else 8765
OPEN_BROWSER = "--no-browser" not in sys.argv
CLOSE_GRACE = 5       # seconds to wait after the last tab closes (a reload reconnects within this)
DROP_GRACE = 15 * 60  # a connection lost without a bye: wait this long for the tab to come back
FIRST_TAB_WAIT = 120  # quit if no tab ever opens
KEEPALIVE = 20        # send a tiny comment this often so dead connections are noticed too

live = 0              # number of open game tabs
lock = threading.Lock()
started = time.time()
ever_connected = False
last_close = None
last_bye = None
last_activity = time.time()  # last request of any kind
LOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "server.log")
LYRICS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "lyrics.json")  # every song's lyrics (scripts/time-lyrics.py)


def log(msg):
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + msg + "\n")
    except OSError:
        pass


def touch():
    global last_activity
    with lock:
        last_activity = time.time()


def lyrics_text(data):
    """data/lyrics.json's layout, one lyric line per row (the same as write_all in scripts/import-lyrics.py)."""
    js = lambda v: json.dumps(v, ensure_ascii=False)
    rows = []
    for song in sorted(data, key=int):
        rest = "".join(f",\n  {js(k)}: {js(v)}" for k, v in data[song].items() if k != "lines")
        rows.append(f'{js(song)}: {{\n  "lines": [\n   ' + ",\n   ".join(js(l) for l in data[song]["lines"]) + f"\n  ]{rest}\n }}")
    return "{\n " + ",\n ".join(rows) + "\n}\n"


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # the app's own files: the browser asks each time if they changed, so it never mixes old and new ones
        if self.path.split("?")[0].endswith(("/", ".html", ".js", ".css")):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        touch()
        if self.path.startswith("/__live"):
            return self._live()
        if self.path.startswith("/__ping"):  # lets the page check it's running under this server
            self.send_response(204)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        super().do_GET()

    def _live(self):
        global live, ever_connected, last_close
        self.close_connection = True
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        with lock:
            live += 1
            ever_connected = True
            n = live
        log(f"tab connected (open: {n})")
        try:
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()
            sock = self.connection
            while True:
                readable, _, _ = select.select([sock], [], [], KEEPALIVE)
                if readable:
                    if not sock.recv(1024):  # the browser closed the connection: tab is gone
                        break
                else:
                    self.wfile.write(b": keep-alive\n\n")
                    self.wfile.flush()
        except OSError:
            pass
        finally:
            with lock:
                live -= 1
                last_close = time.time()
                n = live
            log(f"tab connection closed (open: {n})")

    def do_POST(self):
        global last_bye
        touch()
        if self.path.startswith("/__bye"):  # sent by the page when its tab closes or reloads
            with lock:
                last_bye = time.time()
            log("bye (tab closing or reloading)")
            self.send_response(204)
            self.end_headers()
            return
        if self.path.startswith("/__lyrics/") and self.path.endswith("/tag"):
            return self._lyrics_tag(self.path[len("/__lyrics/"):-len("/tag")])
        self.send_error(405)

    def _lyrics_tag(self, song):
        """Radio's debug mode: tags that song's lyrics in data/lyrics.json: "verified" ("ok": true, and the
        "check" marks go), "flagged" ("flag": true) or "check" (neither).
        Only from the game's own page: other sites can't send JSON here, and their Origin differs."""
        origin, size = self.headers.get("Origin", ""), int(self.headers.get("Content-Length") or 0)
        if (not 0 < size < 100 or self.headers.get("Content-Type") != "application/json"
                or origin.split("//")[-1] != self.headers.get("Host")):
            self.close_connection = True
            return self.send_error(400)
        try:
            tag = json.loads(self.rfile.read(size)).get("tag")
        except (ValueError, AttributeError):
            tag = None
        if tag not in ("check", "verified", "flagged"):
            return self.send_error(400)
        try:
            with lock:
                with open(LYRICS, encoding="utf-8") as f:
                    text = f.read()
                data = json.loads(text)
                if song not in data:
                    return self.send_error(404)
                data[song].pop("ok", None)
                data[song].pop("flag", None)
                if tag == "flagged":
                    data[song]["flag"] = True
                if tag == "verified":
                    data[song]["ok"] = True
                    for line in data[song]["lines"]:
                        line.pop("check", None)
                        for part in line["parts"]:
                            part.pop("alt", None)  # what's shown is right, not the other wiki's reading
                with open(LYRICS + ".part", "w", encoding="utf-8") as f:
                    f.write(lyrics_text(data))
                os.replace(LYRICS + ".part", LYRICS)
        except (OSError, ValueError) as e:
            log(f"lyrics not tagged: {e}")
            return self.send_error(500)
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):  # keep the window quiet
        pass


def watchdog(server):
    while True:
        time.sleep(1)
        now = time.time()
        with lock:
            idle = live == 0
            # the last connection went away together with a bye: the tab really closed
            said_bye = last_bye is not None and last_close is not None and abs(last_bye - last_close) < 3
            gone_for = now - last_close if last_close is not None else 0
            quiet_for = now - last_activity
        grace = CLOSE_GRACE if said_bye else DROP_GRACE
        if not ever_connected:
            if now - started > FIRST_TAB_WAIT and quiet_for > FIRST_TAB_WAIT:
                reason = "no game tab ever connected"
                break
        # a page that is still loading songs is still open, whatever happened to its connection
        elif idle and gone_for > grace and quiet_for > grace:
            reason = "tab closed" if said_bye else f"tab gone for {int(gone_for)}s without coming back"
            break
    log(f"shutting down: {reason}")
    print("All game tabs closed. Shutting down.")
    server.shutdown()


class Server(http.server.ThreadingHTTPServer):
    # Listen on IPv6 and IPv4 together (browsers try IPv6 "localhost" first), and never share
    # the port: otherwise another server on the same port could quietly take the game's requests.
    address_family = socket.AF_INET6 if socket.has_ipv6 else socket.AF_INET
    allow_reuse_address = False
    daemon_threads = True

    def server_bind(self):
        if self.address_family == socket.AF_INET6:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):  # Windows
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def already_running(port):
    """True if this game's server is already answering on the port."""
    try:
        import urllib.request
        with urllib.request.urlopen(f"http://localhost:{port}/__ping", timeout=2) as r:
            return r.status == 204
    except Exception:
        return False


def main():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    try:
        server = Server(("::" if Server.address_family == socket.AF_INET6 else "", PORT), Handler)
    except OSError:
        if already_running(PORT):
            print(f"PJSK.fun is already running at http://localhost:{PORT}")
            if OPEN_BROWSER:
                webbrowser.open(f"http://localhost:{PORT}")
            return
        print(f"Port {PORT} is being used by another program.")
        print("Close that program (or restart the PC) and run start.bat again.")
        print("(Your stats are saved per port, so the game always uses this one.)")
        input("Press Enter to close this window.")
        return
    with open(LOG, "w", encoding="utf-8"):
        pass  # a fresh log each run
    log(f"started on port {PORT}")
    threading.Thread(target=watchdog, args=(server,), daemon=True).start()
    url = f"http://localhost:{PORT}"
    print(f"PJSK.fun running at {url}")
    print("This window closes by itself when you close the game tab.")
    if OPEN_BROWSER:
        webbrowser.open(url)
    server.serve_forever()


if __name__ == "__main__":
    main()
