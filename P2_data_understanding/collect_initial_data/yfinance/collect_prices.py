"""Baja el histórico completo de la watchlist desde Yahoo Finance y guarda DOS series por activo:
- data/P2/prices.csv             -> retorno total (Adj Close: dividendos/intereses reinvertidos)
- data/P2/prices_price_only.csv  -> solo precio (Close)
- data/P2/macro.csv              -> VIX, tasas y dólar (sección `macro` de la watchlist)
Para índices de solo precio, `tr_ticker` en la watchlist apunta al índice de retorno total (ej. ^GSPC -> ^SP500TR).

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

FIELDS = ("Close", "Adj Close")


def load_watchlist():
    wl = yaml.safe_load(config.WATCHLIST.read_text())
    return wl["assets"], wl.get("macro", [])


def download(tickers, threads=True):
    raw = yf.download(tickers, period="max", auto_adjust=False, progress=False, threads=threads)
    return {f: raw[f] if f in raw else pd.DataFrame() for f in FIELDS}


def fetch(tickers, retries=3):
    fields = download(tickers)
    # Yahoo a veces falla un ticker suelto (ej. "database is locked" del caché con threads) y deja la
    # columna vacía: se reintenta de a uno y sin threads antes de darlo por perdido.
    for attempt in range(retries):
        empty = [t for t in tickers if t not in fields["Adj Close"] or fields["Adj Close"][t].dropna().empty]
        if not empty:
            break
        time.sleep(2 * (attempt + 1))
        for t in empty:
            retry = download([t], threads=False)
            for f in FIELDS:
                r = retry[f]
                if isinstance(r, pd.Series):
                    r = r.to_frame(t)
                fields[f][t] = r[t] if t in r else float("nan")
    return fields


def tidy(df):
    df.index = pd.to_datetime(df.index).tz_localize(None)
    return df.sort_index().dropna(how="all")


def collect(assets, macro=()):
    """-> (retorno_total, solo_precio, macro), columnas = key de la watchlist."""
    tickers = sorted({t for a in assets for t in (a["ticker"], a.get("tr_ticker")) if t} | {m["ticker"] for m in macro})
    fields = fetch(tickers)
    macro_df = tidy(pd.DataFrame({m["key"]: fields["Close"][m["ticker"]] for m in macro if m["ticker"] in fields["Close"]})).dropna(axis=1, how="all")
    price = pd.DataFrame({a["key"]: fields["Close"][a["ticker"]] for a in assets if a["ticker"] in fields["Close"]})
    total = pd.DataFrame({a["key"]: fields["Adj Close"][a.get("tr_ticker") or a["ticker"]]
                          for a in assets if (a.get("tr_ticker") or a["ticker"]) in fields["Adj Close"]})
    price, total = tidy(price).dropna(axis=1, how="all"), tidy(total).dropna(axis=1, how="all")
    keys = [a["key"] for a in assets]
    return total[[k for k in keys if k in total.columns]], price[[k for k in keys if k in price.columns]], macro_df


def with_backup(new, path):  # path = CSV de salida; el respaldo es el del mismo nombre en la copia vigente de data/backup/
    """Completa lo que Yahoo no devolvió con el CSV guardado (el respaldo del repo): columnas que faltan y fechas anteriores
    al primer dato nuevo (si Yahoo acortara el historial). Lo nuevo manda donde hay datos de los dos; el tramo viejo se
    reescala para empalmar en la primera fecha en común (los dividendos reescriben el retorno total hacia atrás)."""
    folder = config.backup_dir()
    path = folder / path.name if folder else None
    if path is None or not path.exists():
        return new
    old = pd.read_csv(path, index_col="date", parse_dates=True)
    out = new.copy()
    for col in old.columns:
        o = old[col].dropna()
        if col not in out.columns:
            print(f"WARNING {path.name}: Yahoo no devolvió {col}; se usa el dato guardado")
            out = out.join(o)
            continue
        n = out[col].dropna()
        if n.empty or o.index[0] >= n.index[0]:
            continue
        common = o.index.intersection(n.index)
        if len(common) == 0:
            continue
        print(f"WARNING {path.name}: {col} llega a {n.index[0].date()} en Yahoo; se completa hasta {o.index[0].date()} con el dato guardado")
        before = o[o.index < n.index[0]] * (n[common[0]] / o[common[0]])
        out = out.reindex(out.index.union(before.index))
        out[col] = n.combine_first(before)
    return out.sort_index()


def main():
    assets, macro = load_watchlist()
    total, price, macro_df = collect(assets, macro)
    total, price, macro_df = (with_backup(df, path) for df, path in
                              ((total, config.PRICES_CSV), (price, config.PRICE_ONLY_CSV), (macro_df, config.MACRO_CSV)))
    config.P2_DATA.mkdir(parents=True, exist_ok=True)
    total.to_csv(config.PRICES_CSV, index_label="date")
    price.to_csv(config.PRICE_ONLY_CSV, index_label="date")
    macro_df.to_csv(config.MACRO_CSV, index_label="date")
    missing = [a["key"] for a in assets if a["key"] not in total.columns or a["key"] not in price.columns]
    print(f"OK {total.shape[1]} activos, {len(total)} filas, último dato {total.index[-1].date()} (retorno total + solo precio)")
    missing += [m["key"] for m in macro if m["key"] not in macro_df.columns]
    if missing:
        print("WARNING sin datos:", missing)


if __name__ == "__main__":
    main()
