"""Renueva la copia de seguridad de precios (data/backup/AAAA-MM-DD/) con lo que acaba de bajar collect_prices.py.

La copia nueva reemplaza a la vieja SOLO si no pierde nada: cada serie tiene que empezar igual o antes, tener al menos
tantos datos y no terminar antes, y alguna tiene que haber ganado datos recientes. Si Yahoo acortó un historial,
no se toca la copia vieja y se avisa. Se corre a mano (`make backup`) o desde el workflow cada 6 meses.
"""
import shutil
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import pandas as pd

from common import config

FILES = ("prices.csv", "prices_price_only.csv", "macro.csv")


def compare(old: pd.DataFrame, new: pd.DataFrame):
    """-> (pierde, gana): textos con cada serie que perdería datos / que ganó datos. Compara cobertura, no valores
    (los dividendos reescriben el retorno total hacia atrás, así que los valores viejos cambian a propósito)."""
    loses, gains = [], []
    for col in old.columns:
        o = old[col].dropna()
        n = new[col].dropna() if col in new.columns else pd.Series(dtype=float)
        if o.empty:
            continue
        if n.empty:
            loses.append(f"{col}: no vino")
        elif n.index[0] > o.index[0]:
            loses.append(f"{col}: empieza {n.index[0].date()}, antes {o.index[0].date()}")
        elif n.index[-1] < o.index[-1]:
            loses.append(f"{col}: termina {n.index[-1].date()}, antes {o.index[-1].date()}")
        elif len(n) < len(o):
            loses.append(f"{col}: {len(n)} datos, antes {len(o)}")
        elif n.index[-1] > o.index[-1]:
            gains.append(col)
    gains += [c for c in new.columns if c not in old.columns]
    return loses, gains


def main():
    current = config.backup_dir()
    stamp = date.today().isoformat()
    if current is not None and current.name == stamp:
        sys.exit(f"Ya hay una copia de hoy ({current}).")
    if current is not None:
        loses, gains = [], []
        for f in FILES:
            old = pd.read_csv(current / f, index_col="date", parse_dates=True)
            new = pd.read_csv(config.P2_DATA / f, index_col="date", parse_dates=True)
            l, g = compare(old, new)
            loses += [f"{f} {x}" for x in l]
            gains += g
        if loses:
            sys.exit("NO se renueva la copia: perdería datos (Yahoo puede haber acortado el historial).\n  " + "\n  ".join(loses))
        if not gains:
            sys.exit(f"Sin datos nuevos respecto de la copia del {current.name}: no se renueva.")
    target = config.BACKUP_DIR / stamp
    target.mkdir(parents=True)
    for f in FILES:
        shutil.copy(config.P2_DATA / f, target / f)
    if current is not None:
        shutil.rmtree(current)
    print(f"OK copia nueva {target}" + (f" (reemplaza la del {current.name})" if current else ""))


if __name__ == "__main__":
    main()
