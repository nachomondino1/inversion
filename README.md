# Inversión: tablero personal

## Comandos

```bash
make update   # baja precios (Yahoo) + CAPE (Sheet), recalcula indicadores y arma site/data/
make serve    # tablero en http://localhost:8123 (sin caché)
make test     # tests
make alerts   # evalúa common/alerts.yaml (manda Telegram o mail si hay credenciales)
make backup   # renueva la copia de seguridad de precios (después: git add -A data/backup && git commit)
```

## Qué es
Un solo lugar con lo que uso para decidir el portafolio: precios, ratios (SP500/Oro, US/Ex-US, Acciones/Bonos) con su percentil histórico, CAPE por país, caídas del S&P 500 y correlaciones. Las reglas de alerta («cuando el S&P 500 caiga X, hacé Y») viven en `common/alerts.yaml`.

## Estructura (CRISP-DM, ver el playbook en `utils/`)
- `common/`: `config.py` (todos los paths), `data_io.py` (leer/escribir CSV, JSON y YAML), `watchlist.yaml` (qué activos y ratios), `alerts.yaml`, `reference.yaml`.
- `P2_data_understanding/collect_initial_data/`: `yfinance/` (precios, pesos por sector, copia de seguridad) y `sheet/` (CAPE por país).
- `P3_data_preparation/`: `construct_indicators.py` (retornos, ratios, percentiles, correlaciones, CAPE), `construct_drawdowns.py` e `construct_investors.py` (página Riesgo: episodios de caída del S&P 500 y el experimento de los cinco inversores), `construct_correlation_matrix.py` (correlación entre países).
- `P6_deployment/`: `generate_site.py` (arma `site/data/`), `check_alerts.py`, `serve.py`.
- `P1`, `P4`, `P5`: vacías por ahora (solo README).
- `tests/`: un archivo por módulo del pipeline.
- `data/`: `P2_data_understanding/price_countries/` (CSV de Investing exportados a mano) y `backup/` (copia de seguridad de los precios de Yahoo, con la fecha; se renueva cada 6 meses desde el workflow y solo si no pierde datos) son lo único versionado. El resto se regenera en cada deploy.
- `ANALYSIS_PLAYBOOK.md`: cómo se decide si un ratio se muestra como ratio o como caída relativa (leerlo antes de agregar un ratio nuevo).
- `DECISIONS.md`: por qué está hecho así, y lo que se descartó a propósito.
- `old/`: código viejo (valuación, estrategias Pine, correlación en Excel). Gitignoreada, solo local.

## El sitio (`site/`)
Es lo que se publica. `index.html` (Mercado) es la home: se llega con el logo. La navegación vive en `js/nav.js` (`SECTIONS` para la barra, `FOOTER` para el pie).

- **Valor de mercado** (`valuacion.html`): CAPE mundial con su percentil y retornos siguientes del S&P 500, más el clima del mercado (VIX y dólar).
- **Asset allocation** (`clases.html`, «Entre clases»): ratios entre clases, tasas y «¿Se mueven distinto?».
- **Renta variable**: `pais.html`, `sector.html`, `tamano.html`.
- **En el pie** (consulta ocasional): `riesgo.html` (caídas, calculadora de tolerancia, inversores), `correlacion.html` (todas las correlaciones), `graficos.html` (las formas de mirar un activo o un par, con pros y contras) y `reglas.html` (cada regla de `alerts.yaml` con su estado de hoy, por qué existe y su riesgo; campos `title`/`when`/`why`/`risk`).
- `asset-allocation.html`, `caidas.html`, `diversificacion.html` y `renta-variable.html` son redirects de links viejos.
- **JS** (globales, un `<script>` por archivo; sin módulos ES por el caché de Pages, ver `DECISIONS.md`): `lib.js` es lo compartido (formatos, `loadJSON`, gráficos, tablas ordenables) y se carga siempre; `dashboard.js` arma las páginas de indicadores; `mercado.js` el bloque «S&P 500 hoy» de la home; `caidas.js` + `calculadora.js` la página Riesgo; `reglas.js` y `graficos.js` las suyas.
- **CSS**: `css/components/` con `base.css` (tokens), `nav.css`, `cards.css` y `tables.css`.
- `site/data/` lo arma `generate_site.py` y no se versiona.

## Agregar cosas
- Referencia de tamaño (large/mid/small): editar `common/reference.yaml`. País y sector se bajan solos.
- Un activo o ratio: editarlo en `common/watchlist.yaml` y `make update`. Para que un ratio aparezca en una página hay que sumar su `key` a `RATIO_BOXES` en `site/js/dashboard.js`.
- Una alerta: `common/alerts.yaml` (`price`, `ratio`, `ratio_pctile`, `ratio_zscore`, `return`, `cape_pctile`; `and:` suma condiciones, p. ej. caída del S&P 500 + CAPE mundial).
- Canales de alerta: secrets `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (principal), o `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `ALERT_TO` para mail; en GitHub (o `.env` local).
