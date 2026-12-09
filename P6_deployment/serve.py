"""Servidor local del sitio: sin caché, y regenera las páginas HTML desde P6_deployment/templates/ en cada pedido
(se edita una plantilla y un reload normal ya la ve). Uso: make serve. Puerto 8123, o el de la variable PORT."""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import config
from P6_deployment.build_pages import build_pages


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0].endswith(("/", ".html")):
            build_pages(Path(self.directory))
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def make_server(directory: Path = config.SITE_DIR, port: int = 8123) -> ThreadingHTTPServer:
    return ThreadingHTTPServer(("", port), partial(Handler, directory=str(directory)))


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8123))
    print(f"http://localhost:{port}")
    make_server(port=port).serve_forever()
