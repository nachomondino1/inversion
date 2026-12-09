"""P3 construct_fundamentals: ventanas rodantes, mejores días perdidos y correlación con las tasas."""
import unittest

import numpy as np
import pandas as pd

from P3_data_preparation.construct_fundamentals import best_days, calendar_years, rolling_windows


class Fundamentals(unittest.TestCase):
    def test_ventanas_y_anios(self):
        idx = pd.bdate_range("2000-01-03", "2030-12-31")
        sube = pd.Series(np.linspace(100, 400, len(idx)), index=idx)
        w = rolling_windows(sube)
        self.assertEqual([r["years"] for r in w], [1, 5, 10, 20])
        self.assertTrue(all(r["loss"] == 0 and r["median"] > 0 for r in w))     # una serie que solo sube nunca termina en pérdida
        self.assertEqual(calendar_years(sube)["negative"], 0)
        baja = pd.Series(np.linspace(400, 100, len(idx)), index=idx)
        self.assertEqual(rolling_windows(baja)[0]["loss"], 1)

    def test_perderse_los_mejores_dias_cuesta(self):
        idx = pd.bdate_range("2000-01-03", "2030-12-31")
        rng = np.random.default_rng(1)
        s = pd.Series(100 * np.cumprod(1 + rng.normal(0.0004, 0.01, len(idx))), index=idx)
        rows = best_days(s)["rows"]
        self.assertEqual([r["missed"] for r in rows], [0, 10, 20, 30, 40])
        self.assertTrue(all(a["annual"] > b["annual"] for a, b in zip(rows, rows[1:])))   # cada día perdido resta


if __name__ == "__main__":
    unittest.main()
