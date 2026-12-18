"""Leer y escribir los archivos de datos que comparten varias fases (CSV con fecha, JSON, YAML)."""
import json
from pathlib import Path

import pandas as pd
import yaml

from common import config


def read_dated_csv(path: Path) -> pd.DataFrame:
    """CSV con la columna `date` como índice (precios, macro, CAPE)."""
    return pd.read_csv(path, index_col="date", parse_dates=True)


def write_csv(obj, path: Path, index_label: str = "date") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    obj.to_csv(path, index_label=index_label)


def read_json(path: Path):
    return json.loads(path.read_text())


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False))


def read_yaml(path: Path):
    return yaml.safe_load(path.read_text())


def stamp() -> str:
    """Marca de generación (`generated`) de los JSON, en hora argentina (el runner de GitHub corre en UTC).
    Si existe `descarga.txt` (lo escribe el workflow al bajar datos de Yahoo), usa esa hora: en un push que reusa
    los datos en caché la marca sigue siendo la de la última descarga real, no la del push."""
    marca = config.P2_DATA / "descarga.txt"
    if marca.exists():
        return marca.read_text().strip()
    return pd.Timestamp.now(tz="America/Argentina/Buenos_Aires").strftime("%Y-%m-%d %H:%M")
