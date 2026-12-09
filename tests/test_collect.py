"""P2 recolección: respaldo de precios de Yahoo y lectura del Sheet de CAPE."""
import contextlib
import io
import tempfile
import unittest
import unittest.mock
from pathlib import Path

import pandas as pd

from P2_data_understanding.collect_initial_data.sheet.collect_cape import parse_weights
from P2_data_understanding.collect_initial_data.yfinance.backup_prices import compare
from P2_data_understanding.collect_initial_data.yfinance.collect_prices import with_backup


class RespaldoDePrecios(unittest.TestCase):
    def setUp(self):
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))  # with_backup avisa por stdout lo que completa

    def test_completa_historial_corto_y_columnas_perdidas(self):
        d = pd.date_range("2000-01-03", periods=6, freq="B")
        old = pd.DataFrame({"A": [1, 2, 3, 4, 5, 6.], "B": [9.0] * 6}, index=d)
        old.index.name = "date"
        folder = Path(tempfile.mkdtemp())
        old.to_csv(folder / "x.csv")
        with unittest.mock.patch("common.config.backup_dir", return_value=folder):
            out = with_backup(pd.DataFrame({"A": [8, 10, 12.]}, index=d[3:]), Path("data/x.csv"))   # Yahoo acortó el historial y perdió B
        self.assertEqual(out["A"].tolist(), [2, 4, 6, 8, 10, 12])               # tramo viejo reescalado para empalmar
        self.assertEqual(out["B"].tolist(), [9.0] * 6)


class RenovarRespaldo(unittest.TestCase):
    def test_no_pierde_datos(self):
        d = pd.date_range("2000-01-03", periods=10, freq="B")
        old = pd.DataFrame({"A": range(10), "B": range(10)}, index=d, dtype=float)
        mejor = old.reindex(pd.date_range("2000-01-03", periods=12, freq="B"))
        mejor["A"] = range(12)                                                      # A ganó dos días; B quedó igual (con NaN al final)
        self.assertEqual(compare(old, mejor), ([], ["A"]))
        acortado = old.copy(); acortado.loc[d[:3], "A"] = float("nan")              # Yahoo perdió el comienzo de A
        self.assertEqual(len(compare(old, acortado)[0]), 1)
        self.assertEqual(len(compare(old, old.drop(columns="B"))[0]), 1)           # falta una serie


class SheetDeCape(unittest.TestCase):
    def test_parse_weights(self):
        text = ',1.50%,62.40%,97.2%\nDate,Australia,USA,Promedio\n'
        s = parse_weights(text)
        self.assertEqual(s.to_dict(), {"Australia": 1.5, "USA": 62.4})
