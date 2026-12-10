"""Paths y constantes compartidas por todas las fases."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
P2_DATA = DATA_DIR / "P2_data_understanding"
P3_DATA = DATA_DIR / "P3_data_preparation"
BACKUP_DIR = DATA_DIR / "backup"   # COPIA DE SEGURIDAD de los precios de Yahoo, en una carpeta con la fecha (AAAA-MM-DD); hay una sola
SITE_DIR = ROOT / "site"
SITE_DATA_DIR = SITE_DIR / "data"  # lo que el navegador pide por fetch (generate_site.py lo arma; no se versiona)
TEMPLATES_DIR = ROOT / "P6_deployment" / "templates"  # base.html + un fragmento por página: de acá salen los site/*.html (build_pages.py)

WATCHLIST = ROOT / "common" / "watchlist.yaml"
ALERTS = ROOT / "common" / "alerts.yaml"
MARKET_WEIGHTS = ROOT / "common" / "market_weights.yaml"  # pesos del mercado por sector (a mano); los de país vienen del Sheet

PRICES_CSV = P2_DATA / "prices.csv"          # RETORNO TOTAL (Adj Close: con dividendos reinvertidos), columnas = key de la watchlist
PRICE_ONLY_CSV = P2_DATA / "prices_price_only.csv"  # PRECIO sin dividendos (Close), mismas columnas
MACRO_CSV = P2_DATA / "macro.csv"            # VIX, tasas y dólar (Close), columnas = key de `macro` en la watchlist
COUNTRY_ETFS_CSV = P2_DATA / "prices_country_etfs.csv"  # retorno total mensual de los ETF por país (backtest de países baratos)
CAPE_CSV = P2_DATA / "cape_by_country.csv"   # export de la pestaña Data del Sheet
COUNTRY_WEIGHTS_CSV = P2_DATA / "country_weights.csv"  # peso de cada país en el mercado (fila 1 del Sheet)
PRICE_COUNTRIES_DIR = P2_DATA / "price_countries"       # CSV mensuales exportados a mano de Investing (versionados: no se pueden volver a bajar)
COUNTRY_BACKTEST_JSON = P3_DATA / "country_backtest.json"  # retornos y CAPE por país, mes a mes (backtest de países baratos)
CORR_COUNTRIES_JSON = P3_DATA / "corr_countries.json"  # matriz de correlación entre países, para la página
INDICATORS_JSON = P3_DATA / "indicators.json"
INVESTORS_JSON = P3_DATA / "investors.json"            # experimento de los cinco inversores (página Caídas)
FUNDAMENTALS_JSON = P3_DATA / "fundamentals.json"        # riesgo por plazo, mejores días y tasas (página Fundamentos)
DRAWDOWNS_JSON = P3_DATA / "drawdowns.json"            # caídas del S&P 500 (página Caídas)

CAPE_SHEET_ID = "1NugBR4SzWKnUJThRaT7ivS48YJxmaFV6HJMUQ9AIhrE"
CAPE_SHEET_GID = "1021625034"  # pestaña "Data"


def backup_dir():
    """Carpeta de la copia de seguridad vigente (la de fecha más reciente), o None si no hay."""
    return max((d for d in BACKUP_DIR.glob("*") if d.is_dir()), default=None)
