"""Fundamentos del mercado (página Fundamentos): qué tan seguido el S&P 500 termina en pérdida según el plazo, cuánto cuesta
perderse los mejores días y cómo se mueven acciones y bonos con las tasas. Escribe data/P3_data_preparation/fundamentals.json."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
import pandas as pd

from common import config
from common.data_io import read_dated_csv, stamp, write_json

HORIZONS = (1, 5, 10, 20)          # años de cada ventana
MISSED = (10, 20, 30, 40)          # mejores días que se pierde el que sale y vuelve tarde
BEST_DAYS_YEARS = 20


def rolling_windows(price: pd.Series) -> list:
    """Para cada plazo: de todas las ventanas que empiezan a fin de mes, cuántas terminaron en pérdida y el retorno anual (solo precio)."""
    me = price.resample("ME").last()
    out = []
    for h in HORIZONS:
        r = (me.shift(-12 * h) / me).dropna()
        a = r ** (1 / h) - 1
        out.append({"years": h, "n": len(r), "loss": round(float((r < 1).mean()), 4), "median": round(float(a.median()), 4),
                    "worst": round(float(a.min()), 4), "best": round(float(a.max()), 4)})
    return out


def calendar_years(price: pd.Series) -> dict:
    """Años calendario completos (precio de fin de año contra el anterior) y cuántos terminaron en pérdida."""
    r = price.resample("YE").last().pct_change().dropna()
    return {"n": len(r), "negative": int((r < 0).sum()), "from": int(r.index[0].year), "to": int(r.index[-1].year)}


def best_days(total: pd.Series) -> dict:
    """Retorno anual de los últimos BEST_DAYS_YEARS años estando siempre invertido y perdiéndose los k mejores días (esos días rinden 0)."""
    t = total.dropna()
    t = t[t.index >= t.index[-1] - pd.DateOffset(years=BEST_DAYS_YEARS)]
    rets = t.pct_change().dropna()
    ann = lambda r: float(np.prod(1 + r) ** (1 / BEST_DAYS_YEARS) - 1)
    rows = [{"missed": 0, "annual": round(ann(rets), 4)}]
    for k in MISSED:
        r = rets.copy()
        r[r.nlargest(k).index] = 0
        rows.append({"missed": k, "annual": round(ann(r), 4)})
    return {"years": BEST_DAYS_YEARS, "from": t.index[0].strftime("%Y-%m-%d"), "to": t.index[-1].strftime("%Y-%m-%d"), "days": len(rets), "rows": rows}


def rates(total: pd.DataFrame, macro: pd.DataFrame) -> dict:
    """Correlación mensual entre el cambio de la tasa a 10 años (en puntos) y el retorno del S&P 500 y de los bonos largos (TLT)."""
    d = pd.concat([total[["SP500", "TLT"]].resample("ME").last().pct_change(), macro["US10Y"].resample("ME").last().diff().rename("dy")], axis=1).dropna()
    c = d.corr()["dy"]
    return {"from": d.index[0].strftime("%Y-%m"), "to": d.index[-1].strftime("%Y-%m"), "months": len(d),
            "stocks": round(float(c["SP500"]), 2), "long_bonds": round(float(c["TLT"]), 2)}


def build(price: pd.Series, total: pd.DataFrame, macro: pd.DataFrame) -> dict:
    price = price.dropna()
    return {"generated": stamp(), "since": price.index[0].strftime("%Y-%m-%d"), "to": price.index[-1].strftime("%Y-%m-%d"),
            "windows": rolling_windows(price), "years": calendar_years(price), "best_days": best_days(total["SP500"]), "rates": rates(total, macro)}


def main():
    price, total, macro = (read_dated_csv(config.PRICE_ONLY_CSV)["SP500"], read_dated_csv(config.PRICES_CSV), read_dated_csv(config.MACRO_CSV))
    write_json(config.FUNDAMENTALS_JSON, build(price, total, macro))
    print(f"OK fundamentals -> {config.FUNDAMENTALS_JSON.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
