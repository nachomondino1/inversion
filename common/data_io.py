"""Leer y escribir los archivos de datos que comparten varias fases (CSV con fecha, JSON, YAML)."""
import json
from pathlib import Path

import pandas as pd
import yaml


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
    """Marca de generación (`generated`) de los JSON."""
    return pd.Timestamp.now().strftime("%Y-%m-%d %H:%M")
