#!/usr/bin/env python3
"""Agent Monitor collector (w1).

Start:  python3 collector/server.py   (port: $MONITOR_PORT, default 8090)
  GET /api/state -> JSON state (fixture or live mode, see CONTRACT.md)
  GET /          -> static/index.html; other paths served from static/

Standard library only. Never relies on the cwd for static/.
"""
import json
import os
import signal
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

# Import sources.py whatever the cwd is.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sources  # noqa: E402

STATIC_DIR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "static"))

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}


def static_file(rel_path):
    """Resolve a URL path inside static/. Returns an absolute path or None
    (missing file or attempted traversal)."""
    if not rel_path.startswith("/"):
        rel_path = "/" + rel_path
    rel_path = unquote(rel_path).replace("\\\\", "/")
    if ".." in rel_path.split("/"):
        return None
    rel_path = rel_path.lstrip("/")
    if rel_path == "":
        rel_path = "index.html"
    full = os.path.normpath(os.path.join(STATIC_DIR, rel_path))
    if full == STATIC_DIR or not full.startswith(STATIC_DIR + os.sep):
        return None
    if not os.path.isfile(full):
        return None
    return full


class Handler(BaseHTTPRequestHandler):
    server_version = "AgentMonitor/1.0"

    def log_message(self, fmt, *args):  # keep stderr quiet
        pass

    def _send(self, code, body, content_type):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _send_json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/state":
            self._api_state()
            return
        full = static_file(path)
        if full is None:
            self._send(404, b"not found", "text/plain; charset=utf-8")
            return
        ext = os.path.splitext(full)[1].lower()
        ctype = CONTENT_TYPES.get(ext, "application/octet-stream")
        try:
            with open(full, "rb") as f:
                body = f.read()
        except OSError:
            self._send(404, b"not found", "text/plain; charset=utf-8")
            return
        self._send(200, body, ctype)

    def _api_state(self):
        mode = os.environ.get("MONITOR_MODE", "live").lower()
        try:
            if mode == "fixture":
                fx = os.environ.get("MONITOR_FIXTURE")
                if not fx:
                    self._send_json(500, {"error": "MONITOR_FIXTURE not set"})
                    return
                with open(fx, "r", encoding="utf-8") as f:
                    state = json.load(f)  # re-read on each request; returned as-is
            else:
                state = sources.build_state()
        except Exception as e:
            self._send_json(500, {"error": str(e)})
            return
        self._send_json(200, state)

    do_HEAD = do_GET


class Server(ThreadingHTTPServer):
    allow_reuse_address = True


def main():
    port = int(os.environ.get("MONITOR_PORT", "8090"))
    server = Server(("0.0.0.0", port), Handler)

    def _sigterm(signum, frame):
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _sigterm)
    signal.signal(signal.SIGINT, _sigterm)
    print(f"agent monitor: listening on 0.0.0.0:{port} (mode={os.environ.get('MONITOR_MODE', 'live')})",
          flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
