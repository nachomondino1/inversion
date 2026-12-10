"""Arma site/: genera las páginas HTML (build_pages.py), copia los JSON del pipeline a site/data/ y genera rules.json, para que las páginas los consuman por fetch."""
import shutil
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import config
from common.data_io import read_json, read_yaml, write_json
from P6_deployment.build_pages import build_pages
from P6_deployment.check_alerts import conditions, current_value, is_active, load_rules

COPIED = (config.INDICATORS_JSON, config.INVESTORS_JSON, config.DRAWDOWNS_JSON, config.FUNDAMENTALS_JSON, config.CORR_COUNTRIES_JSON, config.COUNTRY_BACKTEST_JSON)


def rules_json() -> list:
    """Reglas de alerta con su estado de hoy (valor actual y si se cumple) para la página Reglas."""
    ind = read_json(config.INDICATORS_JSON)
    return [{"id": r["id"], "idea": r.get("idea", r["id"]), "level": r.get("level", 1), "idea_title": r.get("idea_title", ""), "idea_why": r.get("idea_why", ""), "idea_risk": r.get("idea_risk", ""), "title": r.get("title", r["id"]), "emoji": r.get("emoji", ""), "action": r["action"], "when": r.get("when", ""), "why": r.get("why", ""),
             "risk": r.get("risk", ""), "warning": r.get("warning", ""), "data_date": (((ind.get("cape") or {}).get("world_calc") or {}).get("date") if r["kind"] == "cape_pctile" else None), "message": r["message"], "cross": bool(r.get("cross")), "active": is_active(r, ind),
             "now": [{"kind": c["kind"], "key": c["key"], "period": c.get("period"), "op": c["op"], "value": c["value"],
                      "current": current_value(c, ind)} for c in conditions(r)]}
            for r in load_rules()]


def weights_json() -> dict:
    """Pesos del mercado mundial por país (Sheet) y por sector (a mano), para las páginas de Renta variable."""
    countries = [{"name": r.country, "pct": float(r.weight_pct)} for r in pd.read_csv(config.COUNTRY_WEIGHTS_CSV).itertuples()] if config.COUNTRY_WEIGHTS_CSV.exists() else []
    return {"countries": sorted(countries, key=lambda c: -c["pct"]), **read_yaml(config.MARKET_WEIGHTS)}


def main():
    build_pages()
    config.SITE_DATA_DIR.mkdir(parents=True, exist_ok=True)
    for src in COPIED:
        if src.exists():
            shutil.copy(src, config.SITE_DATA_DIR / src.name)
    write_json(config.SITE_DATA_DIR / "weights.json", weights_json())
    write_json(config.SITE_DATA_DIR / "rules.json", rules_json())
    print("OK site/ (páginas + data/)")


if __name__ == "__main__":
    main()
