PY := venv/bin/python

.PHONY: help update test serve alerts publish
help:
	@echo "make update   - baja precios + CAPE, recalcula indicadores y regenera site/data"
	@echo "make serve    - sitio en http://localhost:8123"
	@echo "make test     - corre los tests"
	@echo "make alerts   - evalua common/alerts.yaml (manda mail si hay SMTP_*)"

update:
	$(PY) P2_data_understanding/collect_initial_data/yfinance/collect_prices.py
	$(PY) P2_data_understanding/collect_initial_data/sheet/collect_cape.py
	$(PY) P2_data_understanding/collect_initial_data/yfinance/collect_sector_weights.py
	$(PY) P3_data_preparation/construct_indicators.py
	$(PY) P3_data_preparation/construct_drawdowns.py
	$(PY) P3_data_preparation/construct_investors.py
	$(PY) P3_data_preparation/construct_correlation_matrix.py
	$(PY) P6_deployment/generate_site.py

alerts:
	$(PY) P6_deployment/check_alerts.py

test:
	$(PY) -m unittest discover -s tests -t .

serve:
	$(PY) P6_deployment/serve.py
