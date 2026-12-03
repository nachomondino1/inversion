"""Matriz de correlación (Pearson) de retornos mensuales entre ETFs por país.

Lee los CSV de Investing de data/P2_data_understanding/price_countries/ (columna "Change %"),
escribe data/P3_data_preparation/corr_matrix.xlsx y corr_countries.json (lo muestra la página).
Se corre a mano cuando se actualizan los CSV: python P3_data_preparation/construct_correlation_matrix.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pandas as pd

from common import config


def read_returns(path: Path):
    """Retornos mensuales (en %) de un CSV de Investing, o None si no trae 'Change %'."""
    df = pd.read_csv(path, encoding="utf-8-sig")
    if "Change %" not in df.columns:
        return None
    df["Date"] = pd.to_datetime(df["Date"], format="%m/%d/%Y")
    return df.set_index("Date")["Change %"].astype(str).str.replace("%", "").astype(float)


def build_matrix(folder: Path) -> pd.DataFrame:
    series = {}
    for f in sorted(folder.glob("*.csv")):
        s = read_returns(f)
        if s is None:
            print(f"WARNING sin columna 'Change %': {f.name}")
            continue
        series[f.stem] = s
    return pd.concat(series, axis=1).corr(method="pearson")


def main():
    folder = config.PRICE_COUNTRIES_DIR
    if not any(folder.glob("*.csv")):
        sys.exit(f"No hay CSV en {folder}")
    corr = build_matrix(folder)
    config.P3_DATA.mkdir(parents=True, exist_ok=True)
    corr.to_excel(config.CORR_XLSX)
    months = pd.concat({f.stem: read_returns(f) for f in folder.glob("*.csv") if read_returns(f) is not None}, axis=1)
    payload = {"keys": list(corr.columns), "months": int(months.dropna(how="all").shape[0]),
               "from": months.index.min().strftime("%Y-%m"), "to": months.index.max().strftime("%Y-%m"),
               "matrix": [[None if pd.isna(v) else round(float(v), 2) for v in row] for row in corr.values]}
    config.CORR_COUNTRIES_JSON.write_text(json.dumps(payload, ensure_ascii=False))
    print(f"OK {len(corr)} ETFs, {payload['months']} meses ({payload['from']} a {payload['to']}) -> {config.CORR_XLSX.name}")


if __name__ == "__main__":
    main()
