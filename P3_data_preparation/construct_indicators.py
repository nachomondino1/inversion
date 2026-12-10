"""Construye los indicadores (retornos, ratios, percentiles, correlaciones, CAPE) -> data/P3/indicators.json."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
import pandas as pd

from common import config
from common.data_io import read_dated_csv, read_yaml, stamp, write_json

CORR_YEARS = 3
# Caídas grandes del mercado para comparar tamaños: (nombre, desde, hasta). Se mide la caída máxima dentro de la ventana.
EPISODES = [("Crisis financiera", "2007-10-01", "2009-03-31"), ("Fines de 2018", "2018-09-01", "2018-12-31"),
            ("COVID", "2020-02-01", "2020-04-30"), ("Suba de tasas", "2022-01-01", "2022-12-31")]
SIZE_KEYS = ["SP500", "IJH", "IWM"]


def pctile(series: pd.Series) -> float:
    """Percentil (0-100) del último valor dentro de su propio histórico."""
    s = series.dropna()
    return float((s <= s.iloc[-1]).mean() * 100)


def period_return(s: pd.Series, days: int):
    s = s.dropna()
    if len(s) < 2:
        return None
    past = s[s.index <= s.index[-1] - pd.Timedelta(days=days)]
    return None if past.empty else float(s.iloc[-1] / past.iloc[-1] - 1)


def ytd_return(s: pd.Series):
    s = s.dropna()
    prev = s[s.index < pd.Timestamp(s.index[-1].year, 1, 1)]
    return None if prev.empty else float(s.iloc[-1] / prev.iloc[-1] - 1)


def weekly(s: pd.Series) -> pd.Series:
    return s.dropna().resample("W-FRI").last().dropna()


def series_payload(s: pd.Series, nd=4) -> dict:
    return {"dates": [d.strftime("%Y-%m-%d") for d in s.index], "values": [round(float(v), nd) for v in s.values]}


def asset_stats(prices: pd.DataFrame, assets: list, price_only: pd.DataFrame = None) -> list:
    """prices = retorno total (con dividendos); price_only = solo precio. Retornos sobre el total; `last` es el
    precio de cotización; `y5_price` el retorno de 5 años solo por precio (la diferencia es lo que aportan dividendos/intereses)."""
    price_only = prices if price_only is None else price_only
    out = []
    for a in assets:
        if a["key"] not in prices:
            continue
        s = prices[a["key"]].dropna()
        if s.empty:  # descarga fallida: se omite el activo en vez de romper todo el deploy
            continue
        p = price_only[a["key"]].dropna() if a["key"] in price_only else s
        out.append({
            **a, "last": round(float(p.iloc[-1]), 4), "last_date": s.index[-1].strftime("%Y-%m-%d"),
            "y5_price": period_return(p, 365 * 5), "y1_price": period_return(p, 365),
            "d1": period_return(s, 1), "m1": period_return(s, 30), "m3": period_return(s, 90), "m6": period_return(s, 180), "y1": period_return(s, 365),
            "y5": period_return(s, 365 * 5), "ytd": ytd_return(s),
            "drawdown": float(s.iloc[-1] / s.cummax().iloc[-1] - 1),
            "vs_ma200": float(p.iloc[-1] / p.tail(200).mean() - 1) if len(p) >= 200 else None,  # tendencia: precio contra su media de 200 datos
            "series": series_payload(weekly(s).tail(52 * 10), 2),
        })
    return out


REVERT_MIN_YEARS, REVERT_MAX_P, REVERT_SIMS = 15, 0.10, 500


def _revert_corr(m: pd.Series) -> float:
    """Correlación entre el desvío del log-ratio respecto de su media (hasta ese mes, sin mirar el futuro) y su cambio en los
    siguientes 12 meses. Negativa = el ratio tiende a volver."""
    z = (m - m.expanding(24).mean()) / m.expanding(24).std()
    d = pd.concat([z, m.shift(-12) - m], axis=1).dropna()
    return float(d.corr().iloc[0, 1]) if len(d) > 24 else float("nan")


def reverts_to_mean(s: pd.Series):
    """¿Un ratio vuelve a su media? Se mide con `_revert_corr` y se compara contra un camino al azar (sin reversión) de la
    misma longitud y volatilidad: con pocos años, hasta un camino al azar da correlaciones negativas por casualidad (a 26 años
    la media es -0.15 y llega a -0.41 en 1 de cada 20), así que un umbral fijo da falsos positivos. Revierte si la correlación
    observada es de las más negativas (p <= 10%) y hay 15+ años de datos; si no, se muestra como caída relativa.
    -> (revierte, correlación, p)."""
    m = np.log(s.resample("ME").last().dropna())
    obs = _revert_corr(m)
    if len(m) < REVERT_MIN_YEARS * 12 or np.isnan(obs):
        return False, round(obs, 2), None
    steps = m.diff().dropna()
    rng = np.random.default_rng(0)  # fijo: el mismo dato da siempre el mismo resultado
    sims = [_revert_corr(pd.Series(np.cumsum(rng.normal(steps.mean(), steps.std(), len(m))), index=m.index)) for _ in range(REVERT_SIMS)]
    p = float(np.mean([c <= obs for c in sims if not np.isnan(c)]))
    return bool(p <= REVERT_MAX_P), round(obs, 2), round(p, 2)


def trending_stats(r: dict, s: pd.Series) -> dict:
    """Ratio que no vuelve a su media (p. ej. acciones / letras: la prima de riesgo lo hace subir siempre), donde el
    nivel o su percentil no dicen nada. Se muestra el drawdown relativo: cuánto lleva A perdiendo contra B desde su máximo."""
    dd = s / s.cummax() - 1
    peak = s.idxmax()
    under = dd[dd.index > peak]
    # racha actual debajo del máximo (años) y peor racha histórica
    below = (dd < 0).astype(int)
    groups = (below != below.shift()).cumsum()
    runs = below.groupby(groups).agg("sum")
    return {
        **r, "last": round(float(dd.iloc[-1]), 4), "kind": "drawdown", "peak": peak.strftime("%Y-%m-%d"), "max_dd": round(float(dd.min()), 4),
        "years_below": round(float(len(under) / 252), 1) if dd.iloc[-1] < 0 else 0.0,
        "longest_below": round(float(runs.max() / 252), 1), "since": s.index[0].strftime("%Y-%m-%d"),
        "series": series_payload(weekly(dd), 4),
    }


def pair_corr(prices: pd.DataFrame, a: str, b: str):
    """Correlación de los retornos mensuales de dos activos en los últimos CORR_YEARS años (None si hay pocos datos)."""
    monthly = prices[[a, b]].resample("ME").last().pct_change(fill_method=None)
    recent = monthly[monthly.index >= monthly.index[-1] - pd.DateOffset(years=CORR_YEARS)].dropna()
    return round(float(recent[a].corr(recent[b])), 2) if len(recent) >= 24 else None


def ratio_stats(prices: pd.DataFrame, ratios: list) -> list:
    out = []
    for r in ratios:
        if r["num"] not in prices or r["den"] not in prices:
            continue
        s = (prices[r["num"]] / prices[r["den"]]).dropna()
        if s.empty:
            continue
        corr = pair_corr(prices, r["num"], r["den"])
        reverts, revert_corr, revert_p = reverts_to_mean(s)
        mean, std = s.mean(), s.std()
        extra = {"corr": corr, "revert_corr": revert_corr, "revert_p": revert_p, "zscore": round(float((s.iloc[-1] - mean) / std), 2)}
        if not reverts:
            out.append({**trending_stats(r, s), **extra})
            continue
        out.append({
            **r, **extra, "last": round(float(s.iloc[-1]), 4), "pctile": round(pctile(s), 1), "mean": round(float(mean), 4),
            "std": round(float(std), 4), "since": s.index[0].strftime("%Y-%m-%d"),
            "series": series_payload(weekly(s), 4),
        })
    return out


def correlations(prices: pd.DataFrame, assets: list) -> dict:
    """Correlación entre clases de activos. Los ETF por país y por sector quedan afuera: los países tienen su correlación en la página País."""
    keep = [a["key"] for a in assets if a.get("group") not in ("Paises", "Sectores", "Industrias", "Tamaño") and a["key"] in prices.columns]
    monthly = prices[keep].resample("ME").last().pct_change(fill_method=None)
    recent = monthly[monthly.index >= monthly.index[-1] - pd.DateOffset(years=CORR_YEARS)].dropna(axis=1, thresh=24)
    c = recent.corr()
    return {"years": CORR_YEARS, "keys": list(c.columns), "matrix": [[None if np.isnan(v) else round(float(v), 2) for v in row] for row in c.values]}


def size_episodes(prices: pd.DataFrame, keys=SIZE_KEYS, episodes=EPISODES) -> list:
    """Cómo cayó cada tamaño en las grandes caídas: caída máxima dentro de la ventana y rebote en el año siguiente al piso.
    None si el activo no existía (o no hay un año de datos después del piso)."""
    out = []
    for name, start, end in episodes:
        row = {"name": name, "from": start[:4], "to": end[:4], "assets": {}}
        for k in keys:
            if k not in prices:
                row["assets"][k] = None
                continue
            s = prices[k].dropna()
            w = s[start:end]
            if len(w) < 20 or s.index[0] > pd.Timestamp(start):
                row["assets"][k] = None
                continue
            dd = w / w.cummax() - 1
            low = dd.idxmin()
            after = s[low:low + pd.DateOffset(years=1)]
            rebound = float(after.iloc[-1] / s[low] - 1) if s.index[-1] >= low + pd.DateOffset(years=1) - pd.Timedelta(days=5) else None
            row["assets"][k] = {"drop": round(float(dd.min()), 4), "rebound": None if rebound is None else round(rebound, 4)}
        out.append(row)
    return out


def complete_months(s: pd.Series) -> pd.Series:
    """Último valor de cada mes de una serie diaria, sin el último mes si todavía no terminó: un mes con 4 días de datos
    no es un mes de retorno (sumaba un mes entero de letras contra 4 días de acciones)."""
    m = s.resample("ME").last().dropna()
    if len(m) and (m.index[-1] - s.dropna().index[-1]).days > 4:
        m = m.iloc[:-1]
    return m


CUTS = (50, 75)          # cortes de percentil del CAPE mundial para la tabla de retornos siguientes
FWD_YEARS = (1, 3, 5, 10, 15)


def cape_forward(world: pd.Series, sp: pd.Series, dd_min: float = -0.20) -> list:
    """Retorno mediano del S&P 500 (precio) a 1/3/5/10/15 años según el percentil del CAPE mundial ese mes, para cada corte de CUTS:
    por debajo o por encima del corte, en cualquier momento o con el S&P a `dd_min` o más debajo de su máximo.
    El percentil es sobre toda la historia del CAPE mundial (incluye el futuro: es descriptivo, no un backtest estricto)."""
    m = complete_months(sp)
    dd = (m / m.cummax() - 1)
    w = world.copy(); w.index = w.index + pd.offsets.MonthEnd(0)
    df = pd.DataFrame({"cape": w, "pct": w.rank(pct=True) * 100, "dd": dd}).dropna()
    for y in FWD_YEARS:
        df[y] = (m.shift(-12 * y) / m - 1).reindex(df.index)
    out = []
    for cut in CUTS:
        rows = []
        for label, mask in ((f"Percentil ≤ {cut}", df.pct <= cut), (f"Percentil > {cut}", df.pct > cut)):
            for dd_on in (False, True):
                sel = df[mask & (df.dd <= dd_min)] if dd_on else df[mask]
                row = {"label": label, "dd": dd_on, "n": int(len(sel))}
                for y in FWD_YEARS:
                    r = sel[y].dropna()
                    row[str(y)] = {"n": int(len(r)), "median": round(float(r.median()), 4)} if len(r) else None
                rows.append(row)
        out.append({"cut": cut, "cape_cut": round(float(df.cape[df.pct <= cut].max()), 1), "rows": rows})
    return out


EQUITY_MIXES = (100, 80, 60, 40, 20, 0)   # % en renta variable de cada asignación; el resto va a letras
ALLOC_YEARS = (1, 3, 5, 10, 15, 20)
BUCKETS = ((0, 50), (50, 75), (75, 100))  # tramos de percentil del CAPE mundial al empezar


def _tiers(pct: pd.Series, lo: float, hi: float) -> pd.Series:
    return ((pct > lo) & (pct <= hi)) if lo else (pct <= hi)


def _past_percentile(s: pd.Series, min_months: int = 60) -> pd.Series:
    """Percentil de cada mes usando SOLO la historia hasta ese mes (lo que se podía saber entonces), desde `min_months` meses de datos."""
    return s.expanding(min_periods=min_months).apply(lambda x: (x <= x.iloc[-1]).mean() * 100, raw=False)


def _independent(ann: pd.Series, pos: np.ndarray, step: int):
    """Períodos que NO se solapan: de los meses de inicio `pos` (posiciones en meses) se toma el primero y después cada uno a `step`
    meses o más del anterior. Como el resultado depende de desde qué mes se empieza a contar, se prueba cada punto de partida
    y se devuelve el rango de la mediana y de la cantidad de períodos."""
    meds, ks = [], []
    for o in range(step):
        pick, last = [], None
        for j, p in enumerate(pos):
            if p >= pos[0] + o and (last is None or p >= last + step):
                pick.append(j); last = p
        ks.append(len(pick))
        if pick:
            meds.append(float(np.median(ann.values[pick])))
    return {"k": [min(ks), max(ks)], "lo": round(min(meds), 4), "hi": round(max(meds), 4)} if meds else None


def allocation_robustness(world: pd.Series, usa: pd.Series, m: pd.Series) -> dict:
    """100% acciones: mediana anualizada a 5/10/15 años por tramo de CAPE con tres definiciones de «caro» (base; percentil
    solo con historia previa; CAPE de EE.UU.) y los episodios del tramo caro. Sirve para ver cuánto depende el resultado de cómo se mide."""
    shift = lambda x: x.set_axis(x.index + pd.offsets.MonthEnd(0))
    w, u = shift(world.dropna()), shift(usa.dropna())
    fwd = {y: ((m.shift(-12 * y) / m) ** (1 / y) - 1) for y in (5, 10, 15)}
    ok = lambda idx: pd.Series(idx >= m.index[1], index=idx)
    variants = []
    for key, label, pct in (("base", "Base: percentil sobre toda la historia (mira el futuro)", w.rank(pct=True) * 100),
                            ("past", "Percentil usando solo la historia previa a cada mes", _past_percentile(w)),
                            ("usa", "CAPE de EE.UU. (el país del S&P 500), percentil sobre toda la historia", u.rank(pct=True) * 100)):
        cells = {}
        for y in fwd:
            f = fwd[y].reindex(pct.index)
            for i, (lo, hi) in enumerate(BUCKETS):
                sel = f[_tiers(pct, lo, hi) & ok(pct.index)].dropna()
                cells[f"{y}|{i}"] = {"n": int(len(sel)), "median": round(float(sel.median()), 4)} if len(sel) else None
        variants.append({"key": key, "label": label, "cells": cells})
    # episodios del tramo caro (CAPE mundial en el percentil > 75): rachas de meses separadas por más de un año
    pct = w.rank(pct=True) * 100
    top = pct[(pct > BUCKETS[-1][0]) & ok(pct.index)].index
    runs, cur = [], [top[0]] if len(top) else []
    for d in top[1:]:
        if (d.year - cur[-1].year) * 12 + d.month - cur[-1].month > 12:
            runs.append(cur); cur = []
        cur.append(d)
    if cur:
        runs.append(cur)
    episodes = []
    for r in runs:
        f5 = fwd[5].reindex(r).dropna()
        episodes.append({"from": r[0].strftime("%Y-%m"), "to": r[-1].strftime("%Y-%m"), "months": len(r), "n5": int(len(f5)),
                         "median5": round(float(f5.median()), 4) if len(f5) else None})
    return {"variants": variants, "episodes": episodes}


def cape_allocation(world: pd.Series, stocks_tr: pd.Series, cash_yield: pd.Series, usa: pd.Series = None) -> dict:
    """Retorno anualizado a 1/3/5/10/15/20 años de cada mezcla acciones/letras, según el tramo de percentil del CAPE mundial al empezar.
    Acciones = S&P 500 retorno total (^SP500TR, dividendos reinvertidos; desde 1988). Letras = T-bill de 13 semanas (^IRX): cada mes
    devenga la tasa de cierre del mes anterior / 12. Mezcla rebalanceada cada mes. Todo en USD nominales, sin comisiones ni impuestos.
    Por celda: mediana, peor caso y % de veces que terminó en pérdida (nominal). Meses de inicio superpuestos. Descriptivo, no un backtest estricto."""
    m = complete_months(stocks_tr)
    rs = m.pct_change()
    rc = (cash_yield.resample("ME").last().shift(1) / 1200).reindex(m.index)  # tasa vigente al empezar el mes, como retorno mensual
    w = world.copy(); w.index = w.index + pd.offsets.MonthEnd(0)
    pct = (w.rank(pct=True) * 100)
    out = {"mixes": list(EQUITY_MIXES), "from": m.index[0].strftime("%Y-%m"), "to": m.index[-1].strftime("%Y-%m"),
           "buckets": [{"lo": lo, "hi": hi, "cape_hi": round(float(w[pct <= hi].max()), 1)} for lo, hi in BUCKETS], "cells": {}}
    for eq in EQUITY_MIXES:
        cum = (1 + (eq / 100 * rs + (1 - eq / 100) * rc)).fillna(1).cumprod()
        for y in ALLOC_YEARS:
            fwd = (cum.shift(-12 * y) / cum - 1).reindex(pct.index)
            for i, (lo, hi) in enumerate(BUCKETS):
                sel = fwd[_tiers(pct, lo, hi) & (pct.index >= m.index[1])].dropna()
                ann = (1 + sel) ** (1 / y) - 1
                out["cells"][f"{eq}|{y}|{i}"] = {"n": int(len(sel)), "median": round(float(ann.median()), 4),
                                                  "worst": round(float(ann.min()), 4), "loss": round(float((sel < 0).mean()), 3),
                                                  "ind": _independent(ann, m.index.get_indexer(sel.index), 12 * y)} if len(sel) else None
    # Serie mensual para la regla lineal de la página (se recalcula en el navegador con los parámetros que elija el usuario):
    # retorno del mes de acciones (rs) y letras (rc) y el percentil del CAPE mundial conocido AL EMPEZAR cada mes (solo con la historia previa).
    pp = _past_percentile(w).reindex(m.index).shift(1)
    ok = rs.notna() & rc.notna() & pp.notna()
    out["series"] = {"dates": [d.strftime("%Y-%m") for d in m.index[ok]], "pct": [round(float(v), 1) for v in pp[ok]],
                     "rs": [round(float(v), 5) for v in rs[ok]], "rc": [round(float(v), 5) for v in rc[ok]]}
    if usa is not None:
        out["robust"] = allocation_robustness(world, usa, m)
    return out


def cape_stats(cape: pd.DataFrame, sp: pd.Series = None, alloc_inputs: tuple = None) -> dict:
    last = cape.dropna(how="all").iloc[-1]
    countries = []
    for col in cape.columns:
        s = cape[col].dropna()
        if col in ("Promedio", "Promedio ponderado tamaño") or s.empty:
            continue
        q = s.quantile([.1, .25, .75, .9])
        countries.append({"country": col, "last": round(float(s.iloc[-1]), 2), "pctile": round(pctile(s), 1),
                          "median": round(float(s.median()), 2), "since": s.index[0].strftime("%Y"),
                          "p10": round(float(q[.1]), 2), "p25": round(float(q[.25]), 2),
                          "p75": round(float(q[.75]), 2), "p90": round(float(q[.9]), 2),
                          "values": [None if np.isnan(v) else round(float(v), 2) for v in cape[col].values]})
    countries.sort(key=lambda x: -x["pctile"])
    usa, world = cape["USA"].dropna(), cape["Promedio ponderado tamaño"].dropna()
    rel = (cape["USA"] / cape["Promedio ponderado tamaño"]).dropna()
    calc = None  # CAPE mundial = "Promedio ponderado tamaño" del Sheet (pesos de mercado por país); lo usa la sección Valor de mercado de Asset allocation
    if not world.empty:
        q = world.quantile([.1, .25, .75, .9])
        calc = {"last": round(float(world.iloc[-1]), 2), "pctile": round(pctile(world), 1), "pctile_prev": round(pctile(world.iloc[:-1]), 1) if len(world) > 1 else None, "median": round(float(world.median()), 2),
                "p10": round(float(q[.1]), 2), "p25": round(float(q[.25]), 2), "p75": round(float(q[.75]), 2), "p90": round(float(q[.9]), 2),
                "since": world.index[0].strftime("%Y"), "date": world.index[-1].strftime("%Y-%m-%d"),
                "skew": round(float(world.skew()), 2), "kurt": round(float(world.kurt()), 2),
                "forward": cape_forward(world, sp) if sp is not None else [],
                "allocation": cape_allocation(world, *alloc_inputs, usa=usa) if alloc_inputs else None}
    return {
        "world_calc": calc,
        "date": last.name.strftime("%Y-%m-%d"), "countries": countries,
        "dates": [d.strftime("%Y-%m-%d") for d in cape.index],  # eje común; cada país trae `values` alineado (null = sin dato)
        "usa": series_payload(usa, 2), "world": series_payload(world, 2),
        "usa_vs_world": {"last": round(float(rel.iloc[-1]), 2), "pctile": round(pctile(rel), 1)},
    }


def macro_stats(macro: pd.DataFrame, items: list) -> list:
    """Clima del mercado: VIX, tasa a 10 años, dólar y la curva (10 años menos 3 meses). `change` es el cambio a 1 año:
    en puntos (pp) para tasas y curva, en % para VIX y dólar. Percentiles sobre toda la historia disponible."""
    series = {m["key"]: (macro[m["key"]].dropna(), m["name"]) for m in items if m["key"] in macro}
    if "US10Y" in series and "US3M" in series:
        both = pd.concat([series["US10Y"][0], series["US3M"][0]], axis=1).dropna()
        series["CURVE"] = (both.iloc[:, 0] - both.iloc[:, 1], "Curva de tasas (10 años menos 3 meses)")
    series.pop("US3M", None)  # solo sirve para armar la curva
    out = []
    for key, (s, name) in series.items():
        if s.empty:
            continue
        rate = key in ("US10Y", "CURVE")
        past = s[s.index <= s.index[-1] - pd.Timedelta(days=365)]
        change = None if past.empty else float(s.iloc[-1] - past.iloc[-1]) if rate else float(s.iloc[-1] / past.iloc[-1] - 1)
        out.append({"key": key, "name": name, "unit": "pp" if rate else "", "last": round(float(s.iloc[-1]), 2),
                    "last_date": s.index[-1].strftime("%Y-%m-%d"), "change": change, "change_kind": "pp" if rate else "pct",
                    "pctile": round(pctile(s), 1), "since": s.index[0].strftime("%Y"), "series": series_payload(weekly(s).tail(52 * 10), 2)})
    order = ["VIX", "CURVE", "US10Y", "DXY"]
    return sorted(out, key=lambda m: order.index(m["key"]) if m["key"] in order else 99)


def build() -> dict:
    wl = read_yaml(config.WATCHLIST)
    prices, price_only = read_dated_csv(config.PRICES_CSV), read_dated_csv(config.PRICE_ONLY_CSV)
    out = {"generated": stamp(),
           "assets": asset_stats(prices, wl["assets"], price_only), "ratios": ratio_stats(prices, wl["ratios"]),
           "correlations": correlations(prices, wl["assets"]),
           "size_episodes": size_episodes(prices)}
    if config.MACRO_CSV.exists():
        out["macro"] = macro_stats(read_dated_csv(config.MACRO_CSV), wl.get("macro", []))
    if config.CAPE_CSV.exists():
        macro = read_dated_csv(config.MACRO_CSV) if config.MACRO_CSV.exists() else None
        alloc = (prices["SP500"].dropna(), macro["US3M"].dropna()) if macro is not None and "US3M" in macro else None
        out["cape"] = cape_stats(read_dated_csv(config.CAPE_CSV), price_only["SP500"].dropna(), alloc)
    return out


def main():
    data = build()
    write_json(config.INDICATORS_JSON, data)
    print(f"OK {len(data['assets'])} activos, {len(data['ratios'])} ratios -> {config.INDICATORS_JSON.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
