"""Baja la pestaña Data del Sheet de CAPE/PE por país (CSV export público) -> data/P2/cape_by_country.csv."""
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import pandas as pd
import requests

from common import config

URL = (f"https://docs.google.com/spreadsheets/d/{config.CAPE_SHEET_ID}"
       f"/export?format=csv&gid={config.CAPE_SHEET_GID}")


def parse(text: str) -> pd.DataFrame:
    # fila 1 = pesos por país, fila 2 = encabezados
    df = pd.read_csv(io.StringIO(text), header=1)
    df = df.rename(columns={df.columns[0]: "date"})
    df["date"] = pd.to_datetime(df["date"], format="%d/%m/%Y", errors="coerce")
    df = df.dropna(subset=["date"]).set_index("date").sort_index()
    df = df.drop(columns=[c for c in df.columns if c.startswith("%") or c.startswith("Unnamed")], errors="ignore")
    return df.apply(pd.to_numeric, errors="coerce").dropna(how="all")


def main():
    r = requests.get(URL, timeout=30)
    r.raise_for_status()
    df = parse(r.text)
    config.P2_DATA.mkdir(parents=True, exist_ok=True)
    df.to_csv(config.CAPE_CSV, index_label="date")
    print(f"OK CAPE: {df.shape[1]} columnas, último dato {df.index[-1].date()}")


if __name__ == "__main__":
    main()
