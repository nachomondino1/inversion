"""Servidor local del sitio sin caché: los cambios se ven con un reload normal. Uso: make serve."""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import config


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    print("http://localhost:8123")
    ThreadingHTTPServer(("", 8123), partial(NoCache, directory=str(config.SITE_DIR))).serve_forever()
