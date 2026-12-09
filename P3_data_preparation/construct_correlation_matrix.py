"""Matriz de correlación (Pearson) de retornos mensuales entre ETFs por país.

Lee los CSV de Investing de data/P2_data_understanding/price_countries/ (columna "Change %"),
escribe data/P3_data_preparation/corr_countries.json (lo muestra la página País).
Se corre con `make update`, o a mano cuando se actualizan los CSV: python P3_data_preparation/construct_correlation_matrix.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pandas as pd

from common import config
from common.data_io import write_json


def read_returns(path: Path):
    """Retornos mensuales (en %) de un CSV de Investing, o None si no trae 'Change %'."""
    df = pd.read_csv(path, encoding="utf-8-sig")
    if "Change %" not in df.columns:
        return None
    df["Date"] = pd.to_datetime(df["Date"], format="%m/%d/%Y")
    return df.set_index("Date")["Change %"].astype(str).str.replace("%", "").astype(float)


def monthly_returns(folder: Path) -> pd.DataFrame:
    """Un CSV por ETF -> una columna por ETF (se lee cada archivo una sola vez)."""
    series = {}
    for f in sorted(folder.glob("*.csv")):
        s = read_returns(f)
        if s is None:
            print(f"WARNING sin columna 'Change %': {f.name}")
            continue
        series[f.stem] = s
    return pd.concat(series, axis=1)


def payload(months: pd.DataFrame) -> dict:
    corr = months.corr(method="pearson")
    return {"keys": list(corr.columns), "months": int(months.dropna(how="all").shape[0]),
            "from": months.index.min().strftime("%Y-%m"), "to": months.index.max().strftime("%Y-%m"),
            "matrix": [[None if pd.isna(v) else round(float(v), 2) for v in row] for row in corr.values]}


def main():
    folder = config.PRICE_COUNTRIES_DIR
    if not any(folder.glob("*.csv")):
        sys.exit(f"No hay CSV en {folder}")
    data = payload(monthly_returns(folder))
    write_json(config.CORR_COUNTRIES_JSON, data)
    print(f"OK {len(data['keys'])} ETFs, {data['months']} meses ({data['from']} a {data['to']}) -> {config.CORR_COUNTRIES_JSON.name}")


if __name__ == "__main__":
    main()
