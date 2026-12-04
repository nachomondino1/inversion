"""Caídas del S&P 500 (precio, desde 1927): episodios, cuánto duran y qué pasó si se entraba a -10/-20/-30%.
Escribe data/P3_data_preparation/drawdowns.json (lo muestra la página Caídas)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
import pandas as pd

from common import config

KEY = "SP500"
MIN_DEPTH = 0.10                     # solo cuentan caídas de 10% o más (pico a piso)
THRESHOLDS = (-0.10, -0.20, -0.30)   # niveles de entrada a evaluar (desde el máximo)
HORIZONS = (1, 3, 5)                 # años hacia adelante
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


def forward_returns(s: pd.Series, dates, years: int) -> list:
    """Retorno de comprar en cada fecha y mantener `years` años; las que no tienen tanto futuro se omiten."""
    out = []
    for d in dates:
        target = d + pd.DateOffset(years=years)
        if target <= s.index[-1]:
            out.append(float(s.asof(target) / s.loc[d] - 1))
    return out


def summarize(rets: list) -> dict:
    if not rets:
        return {"n": 0, "median": None, "pos": None}
    return {"n": len(rets), "median": round(float(np.median(rets)), 4), "pos": round(float(np.mean(np.array(rets) > 0)), 3)}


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


def entry_stats(s: pd.Series) -> dict:
    """Si hubieras comprado al llegar a -X% desde el máximo: cuánto más caía, cuánto tardaba el piso y qué rendía a 1/3/5 años,
    contra comprar en el propio máximo de esas mismas caídas y contra comprar cualquier día."""
    eps = episodes(s)
    rows = []
    for t in THRESHOLDS:
        entries, peaks, extra, to_trough = [], [], [], []
        for e in eps:
            if e["trough"] / e["peak"] - 1 > t:
                continue  # esta caída nunca llegó a ese nivel
            end = e["recovery_date"] or s.index[-1]
            seg = s.loc[e["peak_date"]:end]
            d = seg.index[(seg / e["peak"] - 1 <= t).argmax()]
            entries.append(d)
            peaks.append(e["peak_date"])
            extra.append(float(e["trough"] / s.loc[d] - 1))
            to_trough.append(_days(d, e["trough_date"]))
        rows.append({
            "threshold": t, "n": len(entries),
            "days_peak_to_entry": int(np.median([_days(p, d) for p, d in zip(peaks, entries)])) if entries else None,
            "extra_drop": round(float(np.median(extra)), 4) if entries else None,
            "days_to_trough": int(np.median(to_trough)) if entries else None,
            "entry": {str(h): summarize(forward_returns(s, entries, h)) for h in HORIZONS},
            "at_peak": {str(h): summarize(forward_returns(s, peaks, h)) for h in HORIZONS},
        })
    return {"rows": rows, "all_days": {str(h): summarize(forward_returns(s, s.index[::21], h)) for h in HORIZONS}}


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
        "generated": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "key": KEY, "since": s.index[0].strftime("%Y-%m-%d"),
        "last_date": s.index[-1].strftime("%Y-%m-%d"), "years": round(years, 1),
        "current": {"drawdown": round(cur, 4), "peak_date": peak_d.strftime("%Y-%m-%d"), "days_since_peak": _days(peak_d, s.index[-1]),
                    "pctile": round(float((dd <= cur).mean() * 100), 1),  # % de los días que estuvo igual o más abajo
                    "peak": round(float(s.max()), 2), "last": round(float(s.iloc[-1]), 2)},
        "time_in": [{"threshold": t, "share": round(float((dd <= t).mean()), 4)} for t in THRESHOLDS],
        "buckets": bucket_stats(eps, years), "episodes": sorted(eps, key=lambda e: e["depth"]),
        "entry": entry_stats(s),
        # precio semanal (viernes): la página recalcula el drawdown, la mediana y los cuartiles sobre el período que se elija
        "weekly": {"start": weekly.index[0].strftime("%Y-%m-%d"), "values": [round(float(v), 2) for v in weekly.values]},
        "series": {"dates": [d.strftime("%Y-%m-%d") for d in monthly.index], "values": [round(float(v), 4) for v in monthly.values]},
    }


def main():
    prices = pd.read_csv(config.PRICE_ONLY_CSV, index_col="date", parse_dates=True)
    data = build(prices[KEY])
    config.DRAWDOWNS_JSON.parent.mkdir(parents=True, exist_ok=True)
    config.DRAWDOWNS_JSON.write_text(json.dumps(data, ensure_ascii=False))
    print(f"OK {len(data['episodes'])} caídas de {int(MIN_DEPTH * 100)}%+ desde {data['since']} -> {config.DRAWDOWNS_JSON.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
