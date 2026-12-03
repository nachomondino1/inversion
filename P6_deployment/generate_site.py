"""Copia los indicadores a site/data/ para que el dashboard los consuma por fetch."""
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import config


def main():
    (config.SITE_DIR / "data").mkdir(parents=True, exist_ok=True)
    shutil.copy(config.INDICATORS_JSON, config.SITE_DIR / "data" / "indicators.json")
    print("OK site/data/indicators.json")


if __name__ == "__main__":
    main()
