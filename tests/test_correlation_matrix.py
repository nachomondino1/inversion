"""P3 construct_correlation_matrix: correlación entre ETFs por país a partir de los CSV de Investing."""
import contextlib
import io
import tempfile
import unittest
from pathlib import Path

from P3_data_preparation.construct_correlation_matrix import monthly_returns, payload


class CountryCorrelation(unittest.TestCase):
    def setUp(self):
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))  # avisa por stdout el CSV sin 'Change %'

    def test_read_returns_and_matrix(self):
        rows = lambda ch: 'Date,Change %\n"01/01/2024","{}"\n"02/01/2024","{}"\n"03/01/2024","{}"\n'.format(*ch)
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "A.csv").write_text(rows(("1.0%", "2.0%", "3.0%")))
            (Path(d) / "B.csv").write_text(rows(("2.0%", "4.0%", "6.0%")))
            (Path(d) / "C.csv").write_text(rows(("3.0%", "2.0%", "1.0%")))
            (Path(d) / "D.csv").write_text("Date,Price\n")                      # sin 'Change %': se omite
            out = payload(monthly_returns(Path(d)))
        self.assertEqual(out["keys"], ["A", "B", "C"])
        self.assertEqual((out["months"], out["from"], out["to"]), (3, "2024-01", "2024-03"))
        self.assertEqual(out["matrix"][0], [1.0, 1.0, -1.0])                    # A con A, con B (proporcional) y con C (inversa)
