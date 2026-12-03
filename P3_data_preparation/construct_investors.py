"""Experimento de los cinco inversores: mismo aporte anual, distinto timing, ventanas rodantes sobre el S&P 500.
Escribe data/P3_data_preparation/investors.json (lo muestra la página Caídas)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
import pandas as pd

from common import config

KEY = "SP500"
CONTRIB = 1000                 # aporte por año
HORIZONS = (10, 20)            # años de cada ventana
INVESTORS = [("cash", "Ahorrador", "Guarda la plata en efectivo y nunca invierte."),
             ("perfect", "Timing perfecto", "Cada año compra todo en el día más barato del año (con el diario del futuro)."),
             ("lump", "Lump sum", "Cada año invierte todo el primer día hábil."),
             ("dca", "Mensual", "Invierte 1/12 el primer día hábil de cada mes."),
             ("worst", "Peor timing", "Cada año compra todo en el día más caro del año.")]


def year_buys(s: pd.Series, year: int):
    """Precios de compra de cada inversor para un año de aporte (None = no tiene el año completo)."""
    y = s[s.index.year == year]
    if y.empty:
        return None
    first_of_month = y.groupby(y.index.month).first()
    return {"lump": float(y.iloc[0]), "perfect": float(y.min()), "worst": float(y.max()), "dca": [float(p) for p in first_of_month.values]}


def simulate(s: pd.Series, start: int, years: int) -> dict:
    """Patrimonio final de cada inversor aportando CONTRIB por año durante `years` años y vendiendo al cierre del último."""
    shares = dict.fromkeys(("lump", "perfect", "worst", "dca"), 0.0)
    for year in range(start, start + years):
        b = year_buys(s, year)
        for k in ("lump", "perfect", "worst"):
            shares[k] += CONTRIB / b[k]
        shares["dca"] += sum(CONTRIB / len(b["dca"]) / p for p in b["dca"])
    last = float(s[s.index.year == start + years - 1].iloc[-1])
    out = {k: round(shares[k] * last, 0) for k in shares}
    out["cash"] = float(CONTRIB * years)
    return out


def windows(s: pd.Series, years: int) -> list:
    first, last = s.index[0].year, s.index[-1].year
    if s.index[0].month > 1 or s.index[0].day > 7:
        first += 1                                    # el primer año no está completo
    if s.index[-1] < pd.Timestamp(last, 12, 20):
        last -= 1                                     # el último año tampoco
    return [{"start": y, "end": y + years - 1, "final": simulate(s, y, years)} for y in range(first, last - years + 2)]


def summarize(ws: list) -> dict:
    if not ws:
        return {}
    keys = [k for k, _, _ in INVESTORS]
    contrib = lambda w: CONTRIB * (w["end"] - w["start"] + 1)
    mult = {k: [w["final"][k] / contrib(w) for w in ws] for k in keys}
    ratio = lambda a, b: [w["final"][a] / w["final"][b] - 1 for w in ws]
    return {
        "n": len(ws),
        "multiple": {k: {"median": round(float(np.median(v)), 2), "min": round(float(min(v)), 2), "max": round(float(max(v)), 2)} for k, v in mult.items()},
        "perfect_vs_lump": round(float(np.median(ratio("perfect", "lump"))), 3),      # cuánto suma acertar el mejor día cada año
        "worst_vs_lump": round(float(np.median(ratio("worst", "lump"))), 3),          # cuánto resta el peor día cada año
        "lump_beats_dca": round(float(np.mean([w["final"]["lump"] > w["final"]["dca"] for w in ws])), 3),
        "worst_beats_cash": round(float(np.mean([w["final"]["worst"] > w["final"]["cash"] for w in ws])), 3),
        "lump_beats_cash": round(float(np.mean([w["final"]["lump"] > w["final"]["cash"] for w in ws])), 3),
    }


def build(sources: dict) -> dict:
    out = {"generated": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "contrib": CONTRIB,
           "investors": [{"key": k, "name": n, "desc": d} for k, n, d in INVESTORS], "sources": {}}
    for sk, (label, s) in sources.items():
        s = s.dropna()
        out["sources"][sk] = {"label": label, "from": s.index[0].strftime("%Y"), "to": s.index[-1].strftime("%Y-%m-%d"), "horizons": {}}
        for h in HORIZONS:
            ws = windows(s, h)
            out["sources"][sk]["horizons"][str(h)] = {"windows": ws, "summary": summarize(ws)}
    return out


def main():
    total = pd.read_csv(config.PRICES_CSV, index_col="date", parse_dates=True)[KEY]
    price = pd.read_csv(config.PRICE_ONLY_CSV, index_col="date", parse_dates=True)[KEY]
    data = build({"total": ("Retorno total (con dividendos), desde 1988", total), "price": ("Solo precio, desde 1927", price)})
    config.INVESTORS_JSON.write_text(json.dumps(data, ensure_ascii=False))
    print(f"OK investors -> {config.INVESTORS_JSON.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
