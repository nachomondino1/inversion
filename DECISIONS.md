# Decisiones
- **Precios por yfinance, no Selenium:** más estable que scrapear Investing. Los scrapers viejos quedan para lo que no esté en APIs.
- **Scrapers de Selenium** viven en `P2_data_understanding/collect_initial_data/selenium/` (se corren a mano, no entran al CI). `utils/set_up_logging.py` pasó a `common/`.
- **`old/`** (gitignoreada): `value/`, `trading/`, `calculo_rendimiento.py`, datos y `requirements` viejos. Sale de GitHub; queda en la máquina.
- **Datos generados no versionados** (`data/P2/P3/P6`): se regeneran en CI en cada deploy (modo estricto del playbook, sin JSON commiteado).
- **Sheet por CSV export público** (sin credenciales); el link tiene que seguir siendo "cualquiera con el enlace".
- **Correlación sobre retornos mensuales de 3 años**, no diarios: evita ruido de husos horarios entre mercados.
- **Fases P1, P4, P5 vacías** por ahora (README mínimo).
- **Una sola rama permanente (`master`)** + ramas temporales por cambio: se prueba en local, PR a `master`, y se borra la temporal al mergear. Sin `staging`/`prod` hasta que el proyecto lo necesite.
- **Diseño según `utils/playbooks/DESIGN_PLAYBOOK_unificado.md`:** tokens en `site/css/components/base.css`, un CSS por componente (`nav`, `cards`, `tables`), claro por defecto y oscuro automático sin toggle. Acento azul `#3d5a80` (aclarado en oscuro); verde/rojo solo para subas y bajas. Heatmap con `--heat-pos/--heat-neg` y texto del tema (el blanco no se leía en claro). Retornos sin decimales salvo 1d y 1m. Carga con skeleton, vacío "Sin datos", error en `--bad`. Cards con `overflow-x:auto` para que las tablas anchas scrolleen dentro y no desborden la página en mobile.
