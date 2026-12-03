# Decisiones
- **Precios por yfinance, no Selenium:** más estable que scrapear Investing. Los scrapers viejos quedan para lo que no esté en APIs.
- **Código previo (`collect_data/`, `value/`, `trading/`, `utils/`) no se movió:** había cambios sin commitear y los scrapers dependen de imports relativos. Migrar a fases cuando se toquen.
- **Datos generados no versionados** (`data/P2/P3/P6`): se regeneran en CI en cada deploy (modo estricto del playbook, sin JSON commiteado).
- **Sheet por CSV export público** (sin credenciales); el link tiene que seguir siendo "cualquiera con el enlace".
- **Correlación sobre retornos mensuales de 3 años**, no diarios: evita ruido de husos horarios entre mercados.
- **Fases P1, P4, P5 vacías** por ahora (README mínimo).
