"""Copia los indicadores a site/data/ para que el dashboard los consuma por fetch."""
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import config


def main():
    (config.SITE_DIR / "data").mkdir(parents=True, exist_ok=True)
    shutil.copy(config.INDICATORS_JSON, config.SITE_DIR / "data" / "indicators.json")
    if config.INVESTORS_JSON.exists():
        shutil.copy(config.INVESTORS_JSON, config.SITE_DIR / "data" / "investors.json")
    if config.DRAWDOWNS_JSON.exists():
        shutil.copy(config.DRAWDOWNS_JSON, config.SITE_DIR / "data" / "drawdowns.json")
    if config.CORR_COUNTRIES_JSON.exists():
        shutil.copy(config.CORR_COUNTRIES_JSON, config.SITE_DIR / "data" / "corr_countries.json")
    print("OK site/data/")


if __name__ == "__main__":
    main()
