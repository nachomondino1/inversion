# Inversión: tablero personal

## Comandos

```bash
make update   # baja precios (Yahoo) + CAPE (Sheet), recalcula indicadores
make serve    # tablero en http://localhost:8123
make test     # tests
make alerts   # evalúa common/alerts.yaml (manda mail si hay SMTP_*)
```

## Qué es
Un solo lugar con lo que uso para decidir el portafolio: precios, ratios (SP500/Oro, US/Ex-US, Acciones/Bonos) con su percentil histórico, CAPE por país y correlaciones. Las reglas de alerta ("cuando SP500 toque X, hacé Y") viven en `common/alerts.yaml`.

## Estructura (CRISP-DM, ver playbook en `utils/`)
- `common/`: `config.py`, `watchlist.yaml` (qué activos y ratios), `alerts.yaml`.
- `P2_data_understanding/collect_initial_data/`: `yfinance/` (precios), `sheet/` (CAPE por país).
- `P3_data_preparation/construct_indicators.py`: retornos, ratios, percentiles, correlaciones. `construct_drawdowns.py` y `construct_investors.py`: caídas del S&P 500 (episodios, duración, qué rindió entrar a -10/-20/-30%) y el experimento de los cinco inversores -> página Caídas.
- `P6_deployment/`: `generate_site.py`, `check_alerts.py`.
- `site/`: lo que se publica. `index.html` (Mercado) es la home: se llega con el logo. Tres áreas en la navbar: **Valor de mercado** (`valuacion.html`: CAPE mundial con percentil y retornos siguientes del S&P 500, más el clima del mercado: VIX y dólar; la tasa a 10 años y la curva están en Entre clases) y las dos siguientes, cada una con su sub-nav (Riesgo, Reglas de alerta (`reglas.html`: cada regla de `alerts.yaml` con su estado de hoy, por qué existe y su riesgo; campos `title`/`when`/`why`/`risk`), la tabla de todas las correlaciones y Gráficos (`graficos.html`: las seis formas de mirar un activo o un par, con pros y contras) van en el pie de página, `FOOTER` en `js/nav.js`): **Asset allocation** (Entre clases, que incluye «¿Se mueven distinto?») y **Renta variable** (País, Sector, Tamaño). La navegación está en `js/nav.js` (`SECTIONS`); lo compartido (formatos, gráfico, tablas ordenables) en `js/lib.js`; `asset-allocation.html`, `caidas.html` y `renta-variable.html` son redirects de los links viejos. `data/`: datos generados (no versionados).
- `data/backup/`: copia de seguridad de los precios de Yahoo (si Yahoo falla o acorta el historial, se completa con esto). Carpeta con la fecha de la copia. Se renueva con `make backup` (cada 6 meses lo hace solo el workflow) y solo si no pierde datos.
- `ANALYSIS_PLAYBOOK.md`: cómo se decide si un ratio se muestra como ratio o como caída relativa (leerlo antes de agregar un ratio nuevo).
- `old/`: código viejo (valuación, estrategias Pine, correlación en Excel). Gitignoreada, solo local.

## Agregar cosas
- Referencia de tamaño (large/mid/small): editar `common/reference.yaml`. País y sector se bajan solos.
- Un activo o ratio: editarlo en `common/watchlist.yaml` y `make update`.
- Una alerta: `common/alerts.yaml` (`price`, `ratio`, `ratio_pctile`, `ratio_zscore`, `return`, `cape_pctile`; `and:` suma condiciones, p. ej. caída del S&P 500 + CAPE mundial).
- Mail: secrets `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `ALERT_TO` en GitHub (o `.env` local).
