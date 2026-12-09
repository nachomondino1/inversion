"""P6 build_pages y serve: las páginas de site/ se generan desde las plantillas y el servidor local las mantiene al día."""
import re
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from string import Template
from unittest import mock

from common import config
from P6_deployment.build_pages import REDIRECTS, build_pages, parse_page, render
from P6_deployment.serve import Handler, make_server

BASE = Template((config.TEMPLATES_DIR / "base.html").read_text())


class Render(unittest.TestCase):
    def test_arma_titulo_scripts_y_contenido(self):
        html = render("x.html", "title: Mi página\nscripts: uno dos\n---\n<main>hola</main>\n", BASE)
        self.assertIn("<title>Mi página · Tablero de inversión</title>", html)
        self.assertIn('<body data-page="x.html">', html)
        self.assertIn("<main>hola</main>\n", html)
        orden = [html.index(f'<script src="js/{s}.js">') for s in ("nav", "lib", "uno", "dos")]
        self.assertEqual(orden, sorted(orden))                        # comunes primero, después los propios, en su orden
        self.assertLess(orden[-1], html.index("</body>"))

    def test_sin_scripts_propios(self):
        self.assertEqual(parse_page("title: T\n---\n<main></main>\n"), ("T", [], "<main></main>\n"))

    def test_sin_separador_falla_claro(self):
        with self.assertRaises(ValueError):
            parse_page("title: T\n<main></main>\n")


class SitioGenerado(unittest.TestCase):
    """Chequeos contra las plantillas reales del repo: un script, un CSS o un link de navegación roto se ve acá y no en producción."""

    @classmethod
    def setUpClass(cls):
        cls.out = Path(tempfile.mkdtemp())
        cls.names = build_pages(cls.out)

    def test_cada_pagina_trae_todos_sus_archivos(self):
        for name in self.names:
            html = (self.out / name).read_text()
            for ref in re.findall(r'(?:src|href)="((?:js|css)/[^"?]+)"', html):
                self.assertTrue((config.SITE_DIR / ref).exists(), f"{name} apunta a {ref}, que no existe")

    def test_la_navegacion_apunta_a_paginas_que_existen(self):
        nav = (config.SITE_DIR / "js" / "nav.js").read_text()
        links = set(re.findall(r'"([a-z-]+\.html)"', nav))
        self.assertTrue(links)
        for link in links:
            self.assertIn(link, self.names, f"nav.js linkea {link}, que no se genera")

    def test_los_redirects_van_a_paginas_reales(self):
        for old, new in REDIRECTS.items():
            self.assertIn(new.split("#")[0], self.names)
            self.assertIn(f'url={new}"', (self.out / old).read_text())

    def test_regenerar_no_toca_lo_que_no_cambio(self):
        antes = {n: (self.out / n).stat().st_mtime_ns for n in self.names}
        build_pages(self.out)
        self.assertEqual(antes, {n: (self.out / n).stat().st_mtime_ns for n in self.names})


class ServidorLocal(unittest.TestCase):
    def test_sirve_sin_cache_y_regenera_la_pagina_si_falta(self):
        self.enterContext(mock.patch.object(Handler, "log_message"))   # sin el log de acceso en la salida de los tests
        with tempfile.TemporaryDirectory() as d:
            server = make_server(Path(d), 0)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            self.addCleanup(server.server_close)
            self.addCleanup(server.shutdown)
            with urllib.request.urlopen(f"http://localhost:{server.server_port}/index.html") as r:   # no existe en `d`: se genera al pedirla
                self.assertEqual(r.status, 200)
                self.assertEqual(r.headers["Cache-Control"], "no-store")
                self.assertIn('data-page="index.html"', r.read().decode())


if __name__ == "__main__":
    unittest.main()
