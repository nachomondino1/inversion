# Inversión: tablero personal

## Comandos

```bash
make update   # baja precios (Yahoo) + CAPE (Sheet), recalcula indicadores y arma site/data/
make serve    # tablero en http://localhost:8123 (sin caché; regenera las páginas desde las plantillas en cada pedido)
make test     # tests
make alerts   # evalúa common/alerts.yaml (manda Telegram o mail si hay credenciales)
make backup   # renueva la copia de seguridad de precios (después: git add -A data/backup && git commit)
```

## Qué es
Un solo lugar con lo que uso para decidir el portafolio: precios, ratios (SP500/Oro, Acciones/Bonos) con su percentil histórico, CAPE por país, caídas del S&P 500 y correlaciones. La asignación se decide por perfil de riesgo y la renta variable replica los pesos del mercado; las únicas alertas son de compra (el S&P 500 cae 20% o 30%, o el CAPE mundial baja al percentil 50) (`common/alerts.yaml`, ver `DECISIONS.md`).

## Estructura (CRISP-DM, ver el playbook en `utils/`)
- `common/`: `config.py` (todos los paths), `data_io.py` (leer/escribir CSV, JSON y YAML), `watchlist.yaml` (qué activos y ratios), `market_weights.yaml` (pesos del mercado por sector, a mano), `alerts.yaml` (alertas de compra: caída del S&P 500 en dos niveles y CAPE mundial barato).
- `P2_data_understanding/collect_initial_data/`: `yfinance/` (precios, ETF por país para el backtest de países baratos, copia de seguridad) y `sheet/` (CAPE por país).
- `P3_data_preparation/`: `construct_indicators.py` (retornos, ratios, percentiles, correlaciones, CAPE), `construct_drawdowns.py`, `construct_investors.py` y `construct_fundamentals.py` (página Fundamentos: pérdidas por plazo, mejores días, tasas) (página Riesgo: episodios de caída del S&P 500 y el experimento de los cinco inversores), `construct_correlation_matrix.py` (correlación entre países) y `construct_country_backtest.py` (retornos y CAPE por país, mes a mes, para el mini experimento de Renta variable > País).
- `P6_deployment/`: `generate_site.py` (arma `site/`: páginas + `site/data/`), `build_pages.py` (genera las páginas HTML desde `templates/`), `check_alerts.py`, `serve.py`.
  `templates/base.html` es el `<head>` y los scripts comunes, escritos una vez; `templates/pages/<página>.html` es el contenido de cada una.
- `P1`, `P4`, `P5`: vacías por ahora (solo README).
- `tests/`: un archivo por módulo del pipeline.
- `data/`: `P2_data_understanding/price_countries/` (CSV de Investing exportados a mano) y `backup/` (copia de seguridad de los precios de Yahoo, con la fecha; se renueva cada 6 meses desde el workflow y solo si no pierde datos) son lo único versionado. El resto se regenera en cada deploy.
- `ANALYSIS_PLAYBOOK.md`: cómo se decide si un ratio se muestra como ratio o como caída relativa (leerlo antes de agregar un ratio nuevo).
- `DECISIONS.md`: por qué está hecho así, y lo que se descartó a propósito.
- `old/`: código viejo (valuación, estrategias Pine, correlación en Excel). Gitignoreada, solo local.

## El sitio (`site/`)
Es lo que se publica. **Los `site/*.html` se generan y no se versionan:** se editan las plantillas de `P6_deployment/templates/` (el HTML sale igual que si estuviera escrito a mano, sin costo de rendimiento). `index.html` (Mercado) es la home: se llega con el logo. La navegación vive en `js/nav.js` (`SECTIONS` para la barra, `FOOTER` para el pie).

- **Fundamentos** (`fundamentos.html`, subnavbar Tiempo y riesgo / Caídas / El mercado / Correlación / Cómo mirar los datos): cómo se comporta el mercado, con datos: el tiempo y el interés compuesto (con inflación), riesgo y retorno por plazo, años en pérdida, el costo de perderse los mejores días, mercado y economía (tasas) y correlación entre activos.
- **Asset allocation** (`clases.html`, subnavbar Comparación / #1 / #2): Comparación abre con las dos formas de asignar (perfil de riesgo y valor de mercado) en dos columnas, con los pros de cada una, qué dicen los grandes inversores, tres experimentos (1: retorno del S&P 500 según el CAPE de partida; 2: los cinco inversores; 3: asignar según el valor de mercado con cuatro curvas contra el perfil de riesgo) y un veredicto de qué tan ciertos son los pros. #1 es el perfil de riesgo y los errores comunes del principiante; #2, el simulador de asignación según el CAPE. `valuacion.html` redirige acá.
- **Renta variable** (`renta-variable.html`, con subnavbar País / Sector / Tamaño): pesos del mercado mundial por país y por sector, para replicarlos (país suma el CAPE mundial y por país, y la correlación entre países), y cómo caen las chicas y medianas. También el ratio US / Ex-US y el CAPE por país, para elegir entre instrumentos de renta variable.
- **Renta fija y otros** (`renta-fija-y-otros.html`, subnavbar Renta fija / Commodities y oro): tasas y los ratios acciones/bonos, oro/plata, S&P 500/oro y Bitcoin/oro. No deciden cuánto poner en cada clase, sino qué instrumento usar.
- `asset-allocation.html`, `caidas.html`, `riesgo.html`, `correlacion.html`, `graficos.html`, `diversificacion.html`, `valuacion.html`, `pais.html`, `sector.html` y `tamano.html` son redirects de links viejos (`REDIRECTS` en `build_pages.py`).
- **JS** (globales, un `<script>` por archivo; sin módulos ES por el caché de Pages, ver `DECISIONS.md`): `lib.js` es lo compartido (formatos, `loadJSON`, gráficos, tablas ordenables) y se carga siempre; `dashboard.js` arma las páginas de indicadores; `mercado.js` el bloque «S&P 500 hoy» de la home; `caidas.js` + `calculadora.js` (caídas y calculadora de tolerancia), `graficos.js` (formas de mirar un activo o un par) y `fundamentos.js`, todos en Fundamentos; `reglas.js` la de Reglas; `inversores.js` el experimento de los cinco inversores (en Asset allocation); `graficos.js` el suyo.
- **CSS**: `css/components/` con `base.css` (tokens), `nav.css`, `cards.css` y `tables.css`.
- `site/data/` lo arma `generate_site.py` y no se versiona.

## Agregar cosas
- Una página: `P6_deployment/templates/pages/<nombre>.html` (arranca con `title:` y `scripts:`, ver las existentes) y su link en `site/js/nav.js`. Un test chequea que todo link y script exista.
- Un activo o ratio: editarlo en `common/watchlist.yaml` y `make update`. Para que un ratio aparezca en una página hay que sumar su `key` a `RATIO_BOXES` en `site/js/dashboard.js`.
- Una alerta: `common/alerts.yaml` (`price`, `ratio`, `ratio_pctile`, `ratio_zscore`, `return`, `cape_pctile`; `and:` suma condiciones). Hoy solo hay de compra. `idea` + `level` agrupan niveles de una misma alerta en la página.
- Canales de alerta: secrets `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (principal), o `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `ALERT_TO` para mail; en GitHub (o `.env` local).
