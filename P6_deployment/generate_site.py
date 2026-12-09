"""Copia los indicadores a site/data/ para que el dashboard los consuma por fetch."""
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import yaml

from common import config
from P6_deployment.check_alerts import current_value, holds


def rules_json() -> list:
    """Reglas de alerta con su estado de hoy (valor actual y si se cumple) para la página Reglas."""
    ind = json.loads(config.INDICATORS_JSON.read_text())
    out = []
    for r in yaml.safe_load(config.ALERTS.read_text())["rules"]:
        conds = [r] + r.get("and", [])
        out.append({"id": r["id"], "title": r.get("title", r["id"]), "emoji": r.get("emoji", ""), "when": r.get("when", ""), "why": r.get("why", ""), "risk": r.get("risk", ""),
                    "message": r["message"], "cross": bool(r.get("cross")), "active": all(holds(c, ind) for c in conds),
                    "now": [{"kind": c["kind"], "key": c["key"], "period": c.get("period"), "op": c["op"], "value": c["value"],
                             "current": current_value(c, ind)} for c in conds]})
    return out


def main():
    (config.SITE_DIR / "data").mkdir(parents=True, exist_ok=True)
    shutil.copy(config.INDICATORS_JSON, config.SITE_DIR / "data" / "indicators.json")
    if config.INVESTORS_JSON.exists():
        shutil.copy(config.INVESTORS_JSON, config.SITE_DIR / "data" / "investors.json")
    if config.DRAWDOWNS_JSON.exists():
        shutil.copy(config.DRAWDOWNS_JSON, config.SITE_DIR / "data" / "drawdowns.json")
    if config.CORR_COUNTRIES_JSON.exists():
        shutil.copy(config.CORR_COUNTRIES_JSON, config.SITE_DIR / "data" / "corr_countries.json")
    (config.SITE_DIR / "data" / "rules.json").write_text(json.dumps(rules_json(), ensure_ascii=False))
    print("OK site/data/")


if __name__ == "__main__":
    main()
