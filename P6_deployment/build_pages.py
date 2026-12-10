"""Genera las páginas HTML de site/ desde P6_deployment/templates/.

- `base.html`: el <head> y los scripts comunes (nav.js y lib.js), escritos una sola vez.
- `pages/<nombre>.html`: una por página. Arranca con `title:` y `scripts:` (los JS propios, sin `js/` ni `.js`), una línea
  `---` y después el contenido (<header> y <main>).
Las páginas generadas no se versionan; salen byte a byte como si se hubieran escrito a mano, así que el sitio publicado
es el mismo (sin JS que arme el <head>, sin costo de rendimiento). Se corre con generate_site.py y con serve.py.
Uso suelto: python P6_deployment/build_pages.py
"""
import sys
from pathlib import Path
from string import Template

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import config

COMMON_SCRIPTS = ("nav", "lib")  # van en todas las páginas, en este orden, antes de los propios
# Links viejos que siguen funcionando: página vieja -> página nueva.
REDIRECTS = {"asset-allocation.html": "fundamentos.html#caidas", "caidas.html": "fundamentos.html#caidas",
             "riesgo.html": "fundamentos.html#caidas", "correlacion.html": "fundamentos.html#correlacion", "graficos.html": "fundamentos.html#graficos",
             "diversificacion.html": "fundamentos.html#correlacion", "pais.html": "renta-variable.html#pais", "sector.html": "renta-variable.html#sector", "tamano.html": "renta-variable.html#tamano",
             "valuacion.html": "clases.html#valor-de-mercado"}
REDIRECT = Template('<!DOCTYPE html>\n<html lang="es"><head><meta charset="utf-8"><title>Redirigiendo…</title>'
                    '<meta http-equiv="refresh" content="0; url=$to"><script>location.replace("$to"+location.hash)</script></head>'
                    '<body><a href="$to">Ir a la nueva página</a></body></html>\n')


def parse_page(text: str):
    """-> (título, scripts propios, contenido)."""
    head, sep, body = text.partition("\n---\n")
    if not sep:
        raise ValueError("falta la línea `---` entre el encabezado (title:, scripts:) y el contenido")
    fields = dict(line.split(": ", 1) for line in head.splitlines())
    return fields["title"], fields.get("scripts", "").split(), body


def render(page: str, text: str, base: Template) -> str:
    title, scripts, body = parse_page(text)
    tags = "".join(f'<script src="js/{s}.js"></script>\n' for s in (*COMMON_SCRIPTS, *scripts))
    return base.substitute(title=title, page=page, body=body, scripts=tags)


def write_if_changed(path: Path, text: str) -> None:
    """No toca el archivo si no cambió: el servidor local las regenera en cada pedido y no tiene que pisar lo que otro hilo está leyendo."""
    if not path.exists() or path.read_text() != text:
        path.write_text(text)


def build_pages(out_dir: Path = config.SITE_DIR) -> list:
    """Escribe las páginas y los redirects en `out_dir`. -> nombres de los archivos."""
    out_dir.mkdir(parents=True, exist_ok=True)
    base = Template((config.TEMPLATES_DIR / "base.html").read_text())
    pages = sorted((config.TEMPLATES_DIR / "pages").glob("*.html"))
    for p in pages:
        write_if_changed(out_dir / p.name, render(p.name, p.read_text(), base))
    for old, new in REDIRECTS.items():
        write_if_changed(out_dir / old, REDIRECT.substitute(to=new))
    return [p.name for p in pages] + list(REDIRECTS)


if __name__ == "__main__":
    print(f"OK {len(build_pages())} páginas -> {config.SITE_DIR.relative_to(config.ROOT)}/")
