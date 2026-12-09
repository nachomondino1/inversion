"""Caídas del S&P 500 (precio, desde 1927): episodios y cuánto duran.
Escribe data/P3_data_preparation/drawdowns.json (lo muestra la página Caídas)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
import pandas as pd

from common import config
from common.data_io import read_dated_csv, stamp, write_json

KEY = "SP500"
MIN_DEPTH = 0.10                     # solo cuentan caídas de 10% o más (pico a piso)
THRESHOLDS = (-0.10, -0.20, -0.30)   # niveles de entrada a evaluar (desde el máximo)
BUCKETS = [("10% a 20%", 0.10, 0.20), ("20% a 30%", 0.20, 0.30), ("30% a 50%", 0.30, 0.50), ("50% o más", 0.50, 1.01)]


def episodes(s: pd.Series, min_depth: float = MIN_DEPTH) -> list:
    """Episodios de caída: del máximo al piso y hasta que se recupera ese máximo (recovery None = sigue abierta)."""
    out = []
    peak_d, peak = s.index[0], s.iloc[0]
    trough_d, trough = peak_d, peak

    def close(rec):
        if trough / peak - 1 <= -min_depth:
            out.append({"peak_date": peak_d, "trough_date": trough_d, "recovery_date": rec, "peak": peak, "trough": trough})

    for d, v in s.items():
        if v >= peak:
            close(d)
            peak_d, peak, trough_d, trough = d, v, d, v
        elif v < trough:
            trough_d, trough = d, v
    close(None)
    return out


def _days(a, b):
    return int((b - a).days)


def build_episodes(s: pd.Series) -> list:
    out = []
    for e in episodes(s):
        rec = e["recovery_date"]
        out.append({
            "peak_date": e["peak_date"].strftime("%Y-%m-%d"), "trough_date": e["trough_date"].strftime("%Y-%m-%d"),
            "recovery_date": rec.strftime("%Y-%m-%d") if rec is not None else None,
            "depth": round(float(e["trough"] / e["peak"] - 1), 4),
            "days_to_trough": _days(e["peak_date"], e["trough_date"]),
            "days_to_recover": _days(e["trough_date"], rec) if rec is not None else None,
            "days_total": _days(e["peak_date"], rec) if rec is not None else None,
        })
    return out


def bucket_stats(eps: list, years: float) -> list:
    out = []
    for label, lo, hi in BUCKETS:
        sel = [e for e in eps if lo <= -e["depth"] < hi]
        rec = [e for e in sel if e["days_total"] is not None]
        med = lambda xs: int(np.median(xs)) if xs else None
        out.append({"label": label, "n": len(sel), "every_years": round(years / len(sel), 1) if sel else None,
                    "days_to_trough": med([e["days_to_trough"] for e in sel]),
                    "days_to_recover": med([e["days_to_recover"] for e in rec]),
                    "days_total": med([e["days_total"] for e in rec]), "open": len(sel) - len(rec)})
    return out


def build(s: pd.Series) -> dict:
    s = s.dropna()
    dd = s / s.cummax() - 1
    years = (s.index[-1] - s.index[0]).days / 365.25
    eps = build_episodes(s)
    peak_d = s.index[(s == s.cummax()).values][-1]  # último máximo histórico
    cur = float(dd.iloc[-1])
    monthly = dd.resample("ME").min().dropna()
    weekly = s.resample("W-FRI").last().ffill()
    return {
        "generated": stamp(), "key": KEY, "since": s.index[0].strftime("%Y-%m-%d"),
        "last_date": s.index[-1].strftime("%Y-%m-%d"), "years": round(years, 1),
        "current": {"drawdown": round(cur, 4), "peak_date": peak_d.strftime("%Y-%m-%d"), "days_since_peak": _days(peak_d, s.index[-1]),
                    "pctile": round(float((dd <= cur).mean() * 100), 1),  # % de los días que estuvo igual o más abajo
                    "peak": round(float(s.max()), 2), "last": round(float(s.iloc[-1]), 2)},
        "time_in": [{"threshold": t, "share": round(float((dd <= t).mean()), 4)} for t in THRESHOLDS],
        "buckets": bucket_stats(eps, years), "episodes": sorted(eps, key=lambda e: e["depth"]),
        # precio semanal (viernes): la página recalcula el drawdown, la mediana y los cuartiles sobre el período que se elija
        "weekly": {"start": weekly.index[0].strftime("%Y-%m-%d"), "values": [round(float(v), 2) for v in weekly.values]},
        "series": {"dates": [d.strftime("%Y-%m-%d") for d in monthly.index], "values": [round(float(v), 4) for v in monthly.values]},
    }


def main():
    data = build(read_dated_csv(config.PRICE_ONLY_CSV)[KEY])
    write_json(config.DRAWDOWNS_JSON, data)
    print(f"OK {len(data['episodes'])} caídas de {int(MIN_DEPTH * 100)}%+ desde {data['since']} -> {config.DRAWDOWNS_JSON.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
