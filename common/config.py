"""Paths y constantes compartidas por todas las fases."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
P2_DATA = DATA_DIR / "P2_data_understanding"
P3_DATA = DATA_DIR / "P3_data_preparation"
P6_DATA = DATA_DIR / "P6_deployment"
SITE_DIR = ROOT / "site"

WATCHLIST = ROOT / "common" / "watchlist.yaml"
ALERTS = ROOT / "common" / "alerts.yaml"

PRICES_CSV = P2_DATA / "prices.csv"          # Close ajustado, columnas = key de la watchlist
CAPE_CSV = P2_DATA / "cape_by_country.csv"   # export de la pestaña Data del Sheet
COUNTRY_WEIGHTS_CSV = P2_DATA / "country_weights.csv"  # peso de cada país en el mercado (fila 1 del Sheet)
SECTOR_WEIGHTS_CSV = P2_DATA / "sector_weights.csv"    # pesos sectoriales de VT (Yahoo)
REFERENCE_YAML = ROOT / "common" / "reference.yaml"    # referencias cargadas a mano (tamaño)
INDICATORS_JSON = P3_DATA / "indicators.json"

CAPE_SHEET_ID = "1NugBR4SzWKnUJThRaT7ivS48YJxmaFV6HJMUQ9AIhrE"
CAPE_SHEET_GID = "1021625034"  # pestaña "Data"
