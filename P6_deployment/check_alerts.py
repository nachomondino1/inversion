"""Evalúa common/alerts.yaml contra los indicadores. Manda mail solo si hay reglas disparadas.

Mail por SMTP con variables de entorno (.env o secrets de GitHub): SMTP_HOST, SMTP_PORT,
SMTP_USER, SMTP_PASSWORD, ALERT_TO. Sin ellas, imprime las alertas (dry-run).
"""
import json
import os
import smtplib
import sys
from email.message import EmailMessage
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import yaml

from common import config

OPS = {">=": lambda a, b: a >= b, "<=": lambda a, b: a <= b}


def current_value(rule: dict, ind: dict):
    key = rule["key"]
    if rule["kind"] == "price":
        return next((a["last"] for a in ind["assets"] if a["key"] == key), None)
    r = next((r for r in ind["ratios"] if r["key"] == key), None)
    if r is None:
        return None
    return r["last"] if rule["kind"] == "ratio" else r["pctile"]


def evaluate(rules: list, ind: dict) -> list:
    fired = []
    for rule in rules:
        v = current_value(rule, ind)
        if v is not None and OPS[rule["op"]](v, rule["value"]):
            fired.append({**rule, "current": v})
    return fired


def send(fired: list):
    body = "\n\n".join(f"[{f['id']}] {f['message']}\n  {f['key']} {f['kind']} = {f['current']} ({f['op']} {f['value']})" for f in fired)
    host, to = os.environ.get("SMTP_HOST"), os.environ.get("ALERT_TO")
    if not (host and to):
        print("DRY-RUN (sin SMTP configurado):\n" + body)
        return
    msg = EmailMessage()
    msg["Subject"] = f"Inversión: {len(fired)} alerta(s)"
    msg["From"] = os.environ.get("SMTP_USER", to)
    msg["To"] = to
    msg.set_content(body)
    with smtplib.SMTP_SSL(host, int(os.environ.get("SMTP_PORT", 465))) as s:
        s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        s.send_message(msg)
    print(f"Mail enviado a {to} con {len(fired)} alerta(s)")


def main():
    ind = json.loads(config.INDICATORS_JSON.read_text())
    rules = yaml.safe_load(config.ALERTS.read_text())["rules"]
    fired = evaluate(rules, ind)
    if fired:
        send(fired)
    else:
        print("Sin alertas disparadas.")


if __name__ == "__main__":
    main()
