"""Baja el retorno total mensual (Adj Close, último día de cada mes) de los ETF por país de `country_etfs` en la watchlist
-> data/P2/prices_country_etfs.csv, columnas = key del país (igual que el Sheet de CAPE). Lo usa el backtest de países baratos.

Uso: python P2_data_understanding/collect_initial_data/yfinance/collect_country_etfs.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import pandas as pd
import yfinance as yf

from common import config
from common.data_io import read_yaml, write_csv


def collect(etfs: list) -> pd.DataFrame:
    tickers = [e["ticker"] for e in etfs]
    raw = yf.download(tickers, period="max", auto_adjust=True, progress=False)["Close"]
    raw.index = pd.to_datetime(raw.index).tz_localize(None)
    monthly = raw.sort_index().resample("ME").last()
    out = pd.DataFrame({e["key"]: monthly[e["ticker"]] for e in etfs if e["ticker"] in monthly})
    return out.dropna(how="all")


def main():
    etfs = read_yaml(config.WATCHLIST)["country_etfs"]
    df = collect(etfs)
    if df.shape[1] < len(etfs) // 2:
        sys.exit(f"Yahoo devolvió solo {df.shape[1]} de {len(etfs)} ETF: no se guarda")
    write_csv(df, config.COUNTRY_ETFS_CSV)
    print(f"OK {df.shape[1]} ETF por país, {len(df)} meses ({df.index.min():%Y-%m} a {df.index.max():%Y-%m}) -> {config.COUNTRY_ETFS_CSV.name}")


if __name__ == "__main__":
    main()
