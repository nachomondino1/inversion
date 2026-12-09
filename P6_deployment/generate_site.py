"""Arma site/: genera las páginas HTML (build_pages.py), copia los JSON del pipeline a site/data/, para que las páginas los consuman por fetch."""
import shutil
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import config
from common.data_io import read_yaml, write_json
from P6_deployment.build_pages import build_pages

COPIED = (config.INDICATORS_JSON, config.INVESTORS_JSON, config.DRAWDOWNS_JSON, config.FUNDAMENTALS_JSON, config.CORR_COUNTRIES_JSON)


def weights_json() -> dict:
    """Pesos del mercado mundial por país (Sheet) y por sector (a mano), para las páginas de Renta variable."""
    countries = [{"name": r.country, "pct": float(r.weight_pct)} for r in pd.read_csv(config.COUNTRY_WEIGHTS_CSV).itertuples()] if config.COUNTRY_WEIGHTS_CSV.exists() else []
    return {"countries": sorted(countries, key=lambda c: -c["pct"]), **read_yaml(config.MARKET_WEIGHTS)}


def main():
    build_pages()
    config.SITE_DATA_DIR.mkdir(parents=True, exist_ok=True)
    for src in COPIED:
        if src.exists():
            shutil.copy(src, config.SITE_DATA_DIR / src.name)
    write_json(config.SITE_DATA_DIR / "weights.json", weights_json())
    print("OK site/ (páginas + data/)")


if __name__ == "__main__":
    main()
