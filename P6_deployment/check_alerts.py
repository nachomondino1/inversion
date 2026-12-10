"""Evalúa common/alerts.yaml contra los indicadores. Manda mail solo si hay reglas disparadas.

Canales (variables de entorno, o secrets de GitHub en el workflow); se usan los que estén configurados:
- Telegram (el principal): TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID.
- Mail por SMTP: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, ALERT_TO.
Sin ninguno, imprime las alertas (dry-run). `python P6_deployment/check_alerts.py --test` manda un mensaje de prueba.
"""
import os
import smtplib
import sys
import urllib.parse
import urllib.request
from datetime import datetime
from email.message import EmailMessage
from zoneinfo import ZoneInfo
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import config
from common.data_io import read_json, read_yaml

OPS = {">=": lambda a, b: a >= b, "<=": lambda a, b: a <= b}


def load_rules() -> list:
    return read_yaml(config.ALERTS)["rules"]


def current_value(rule: dict, ind: dict):
    key = rule["key"]
    if rule["kind"] == "cape_pctile":  # percentil histórico del CAPE mundial calculado (key WORLD)
        return ((ind.get("cape") or {}).get("world_calc") or {}).get("pctile")
    if rule["kind"] == "price":
        return next((a["last"] for a in ind["assets"] if a["key"] == key), None)
    if rule["kind"] == "return":  # retorno total en un período: period = d1 | m1 | m3 | m6 | ytd | y1 | y5 | drawdown
        return next((a.get(rule["period"]) for a in ind["assets"] if a["key"] == key), None)
    r = next((r for r in ind["ratios"] if r["key"] == key), None)
    if r is None:
        return None
    if r.get("kind") == "drawdown" and rule["kind"] != "ratio_zscore":  # ratio que no revierte: nivel y percentil no significan nada
        return None
    return {"ratio": r["last"], "ratio_pctile": r.get("pctile"), "ratio_zscore": r.get("zscore")}[rule["kind"]]


def previous_value(rule: dict, ind: dict):
    """Valor del dato anterior (para reglas `return` con período que guarde `<period>_prev`, y `cape_pctile`); None si no hay."""
    if rule["kind"] == "cape_pctile":
        return ((ind.get("cape") or {}).get("world_calc") or {}).get("pctile_prev")
    if rule["kind"] != "return":
        return None
    return next((a.get(rule["period"] + "_prev") for a in ind["assets"] if a["key"] == rule["key"]), None)


def holds(cond: dict, ind: dict) -> bool:
    v = current_value(cond, ind)
    return v is not None and OPS[cond["op"]](v, cond["value"])


def conditions(rule: dict) -> list:
    """La condición de la regla más las extra de `and: [...]` (mismos campos kind/key/op/value)."""
    return [rule, *rule.get("and", [])]


def is_active(rule: dict, ind: dict) -> bool:
    """¿Se cumplen hoy todas las condiciones de la regla? (sin mirar `cross`)."""
    return all(holds(c, ind) for c in conditions(rule))


def evaluate(rules: list, ind: dict) -> list:
    """Reglas disparadas: las que `is_active`. Con `cross: true` avisa solo el día que se cruza el umbral
    (si ayer ya se cumplía, no vuelve a avisar)."""
    fired = []
    for rule in rules:
        if not is_active(rule, ind):
            continue
        prev = previous_value(rule, ind) if rule.get("cross") else None
        if prev is not None and OPS[rule["op"]](prev, rule["value"]):
            continue
        fired.append({**rule, "current": current_value(rule, ind)})
    return fired


def describe(f: dict, ind: dict = None) -> str:
    pct = f["kind"] == "return"
    cur, val = (f"{f['current'] * 100:.1f}%", f"{f['value'] * 100:.1f}%") if pct else (f["current"], f["value"])
    what = f"{f['key']} {f['period']}" if pct else f"{f['key']} {f['kind']}"
    extra = "".join(f"\n  y {c['key']} {c['kind']} {c['op']} {c['value']} (hoy: {current_value(c, ind):.0f})" for c in f.get("and", [])) if ind else ""
    head = f"{f.get('emoji', '')} {f['title']}".strip() if f.get("title") else f"[{f['id']}]"
    return f"{head}\n→ {f['message']}\n  {what} = {cur} ({f['op']} {val}){extra}"


def send_telegram(text: str) -> bool:
    token, chat = os.environ.get("TELEGRAM_BOT_TOKEN"), os.environ.get("TELEGRAM_CHAT_ID")
    if not (token and chat):
        return False
    data = urllib.parse.urlencode({"chat_id": chat, "text": text}).encode()
    urllib.request.urlopen(f"https://api.telegram.org/bot{token}/sendMessage", data, timeout=30).read()
    print("Telegram enviado")
    return True


def send_mail(subject: str, body: str) -> bool:
    host, to = os.environ.get("SMTP_HOST"), os.environ.get("ALERT_TO")
    if not (host and to):
        return False
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = subject, os.environ.get("SMTP_USER", to), to
    msg.set_content(body)
    with smtplib.SMTP_SSL(host, int(os.environ.get("SMTP_PORT", 465))) as s:
        s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        s.send_message(msg)
    print(f"Mail enviado a {to}")
    return True


def send(fired: list, subject: str = None, ind: dict = None):
    """Manda por todos los canales configurados. Si alguno falla, los demás igual se intentan, el mensaje queda
    impreso en el log y el script termina con error (corrida en rojo: GitHub avisa; el deploy de ese día no se hace)."""
    body = "\n\n".join(describe(f, ind) for f in fired)
    subject = subject or f"Inversión: {len(fired)} alerta(s)"
    sent, failed = [], []
    for name, fn, args in [("Telegram", send_telegram, (f"{subject}\n\n{body}",)), ("mail", send_mail, (subject, body))]:
        try:
            sent.append(fn(*args))
        except Exception as e:
            print(f"::error::Falló el envío por {name}: {e}")
            failed.append(name)
    if not any(sent):
        print("SIN ENVIAR (Telegram ni SMTP configurado, o fallaron):\n" + body)
    if failed:
        sys.exit(f"Falló el envío de alertas por: {', '.join(failed)}")


def main():
    if "--test" in sys.argv:
        send([{"id": "prueba", "message": "Mensaje de prueba: las alertas llegan bien. Enviado a las " + datetime.now(ZoneInfo("America/Argentina/Buenos_Aires")).strftime("%H:%M:%S") + " (hora Argentina).", "key": "-", "kind": "ratio", "op": ">=", "value": 0, "current": 0}], "Inversión: prueba")
        return
    ind = read_json(config.INDICATORS_JSON)
    fired = evaluate(load_rules(), ind)
    if fired:
        send(fired, ind=ind)
    else:
        print("Sin alertas disparadas.")


if __name__ == "__main__":
    main()
