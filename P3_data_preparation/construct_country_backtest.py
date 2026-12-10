"""Datos para el backtest «comprar los países más baratos según el CAPE» -> data/P3/country_backtest.json.

Por mes y país: el retorno total del ETF ese mes, el CAPE del país conocido AL EMPEZAR el mes (el del cierre del mes anterior) y su
percentil dentro de la propia historia de ese país hasta ese momento (solo lo ya conocido, sin mirar el futuro).
La página Renta variable (País) arma las carteras con eso. Se corre con `make update`.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
import pandas as pd

from common import config
from common.data_io import read_dated_csv, read_yaml, stamp, write_json

MIN_HIST = 60  # meses de historia del CAPE propio para calcular el percentil


def past_percentile(cape: pd.Series) -> pd.Series:
    """Percentil (0-100) del CAPE de cada mes dentro de su historia hasta ese mes (inclusive). NaN con menos de MIN_HIST meses."""
    v = cape.to_numpy(dtype=float)
    out = np.full(len(v), np.nan)
    for i in range(MIN_HIST - 1, len(v)):
        if not np.isnan(v[i]):
            h = v[: i + 1][~np.isnan(v[: i + 1])]
            out[i] = (h <= v[i]).mean() * 100
    return pd.Series(out, index=cape.index)


def build(prices: pd.DataFrame, cape: pd.DataFrame, names: dict) -> dict:
    """prices: cierre mensual (retorno total) por país; cape: CAPE mensual por país. Ambos con columnas = key del país."""
    prices.index, cape.index = prices.index.to_period("M"), cape.index.to_period("M")
    keys = [k for k in prices.columns if k in cape.columns]
    ret = prices[keys].pct_change(fill_method=None)
    cape = cape[keys]
    cape_start = cape.shift(1)                                    # CAPE conocido al empezar el mes t = el del cierre de t-1
    pct_start = cape.apply(past_percentile).shift(1)
    first = ret.dropna(how="all").index[0]
    idx = ret.loc[first:].index
    r4 = lambda s: [None if pd.isna(x) else round(float(x), 4) for x in s.reindex(idx)]
    r1 = lambda s: [None if pd.isna(x) else round(float(x), 1) for x in s.reindex(idx)]
    return {"generated": stamp(), "from": str(idx[0]), "to": str(idx[-1]), "dates": [str(p) for p in idx],
            "countries": [{"key": k, "name": names.get(k, k)} for k in keys],
            "ret": {k: r4(ret[k]) for k in keys}, "cape": {k: r1(cape_start[k]) for k in keys}, "pct": {k: r1(pct_start[k]) for k in keys}}


def main():
    if not (config.COUNTRY_ETFS_CSV.exists() and config.CAPE_CSV.exists()):
        sys.exit("Falta prices_country_etfs.csv o cape_by_country.csv: no se arma el backtest de países")
    names = {e["key"]: e["name"] for e in read_yaml(config.WATCHLIST)["country_etfs"]}
    data = build(read_dated_csv(config.COUNTRY_ETFS_CSV), read_dated_csv(config.CAPE_CSV), names)
    write_json(config.COUNTRY_BACKTEST_JSON, data)
    print(f"OK {len(data['countries'])} países, {len(data['dates'])} meses ({data['from']} a {data['to']}) -> {config.COUNTRY_BACKTEST_JSON.name}")


if __name__ == "__main__":
    main()
