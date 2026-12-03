"""Baja el histórico completo de la watchlist desde Yahoo Finance -> data/P2/prices.csv.

Uso: python P2_data_understanding/collect_initial_data/yfinance/collect_prices.py
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import pandas as pd
import yaml
import yfinance as yf

from common import config


def load_watchlist():
    return yaml.safe_load(config.WATCHLIST.read_text())["assets"]


def download(tickers, threads=True):
    return yf.download(tickers, period="max", auto_adjust=True, progress=False, threads=threads)["Close"]


def collect(assets, retries=3):
    tickers = [a["ticker"] for a in assets]
    raw = download(tickers)
    # Yahoo a veces falla un ticker suelto (ej. "database is locked" del caché con threads) y deja la
    # columna vacía: se reintenta de a uno y sin threads antes de darlo por perdido.
    for attempt in range(retries):
        empty = [t for t in tickers if t not in raw or raw[t].dropna().empty]
        if not empty:
            break
        time.sleep(2 * (attempt + 1))
        for t in empty:
            retry = download([t], threads=False)
            if isinstance(retry, pd.Series):
                retry = retry.to_frame(t)
            raw[t] = retry[t] if t in retry else float("nan")
    raw = raw.dropna(axis=1, how="all")
    by_ticker = {a["ticker"]: a["key"] for a in assets}
    df = raw.rename(columns=by_ticker)
    df.index = pd.to_datetime(df.index).tz_localize(None)
    df = df.sort_index().dropna(how="all")
    return df[[a["key"] for a in assets if a["key"] in df.columns]]


def main():
    df = collect(load_watchlist())
    config.P2_DATA.mkdir(parents=True, exist_ok=True)
    df.to_csv(config.PRICES_CSV, index_label="date")
    missing = [a["key"] for a in load_watchlist() if a["key"] not in df.columns]
    print(f"OK {df.shape[1]} activos, {len(df)} filas, último dato {df.index[-1].date()}")
    if missing:
        print("WARNING sin datos:", missing)


if __name__ == "__main__":
    main()
