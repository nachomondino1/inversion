"""P3 construct_country_backtest: retorno del mes, CAPE conocido al empezar el mes y percentil solo con historia previa."""
import unittest

import numpy as np
import pandas as pd

from P3_data_preparation import construct_country_backtest as cb


class CountryBacktest(unittest.TestCase):
    def test_past_percentile_only_uses_history(self):
        s = pd.Series(np.arange(1.0, cb.MIN_HIST + 3), index=pd.period_range("2000-01", periods=cb.MIN_HIST + 2, freq="M"))
        p = cb.past_percentile(s)
        self.assertTrue(p.iloc[: cb.MIN_HIST - 1].isna().all())     # sin historia suficiente
        self.assertEqual(p.iloc[cb.MIN_HIST], 100.0)                # creciente: siempre el más caro de lo ya visto

    def test_build_aligns_cape_to_start_of_month(self):
        idx = pd.date_range("2000-01-31", periods=cb.MIN_HIST + 3, freq="ME")
        prices = pd.DataFrame({"A": np.linspace(100, 200, len(idx)), "B": np.linspace(100, 150, len(idx))}, index=idx)
        cape = pd.DataFrame({"A": np.arange(10.0, 10 + len(idx)), "B": np.arange(20.0, 20 + len(idx)), "Z": 1.0}, index=idx)
        out = cb.build(prices, cape, {"A": "Alfa"})
        self.assertEqual([c["name"] for c in out["countries"]], ["Alfa", "B"])           # solo los países con precio y CAPE
        t = len(out["dates"]) - 1
        self.assertEqual(out["cape"]["A"][t], cape["A"].iloc[-2])                       # el CAPE del mes t es el del cierre de t-1
        self.assertAlmostEqual(out["ret"]["A"][t], prices["A"].iloc[-1] / prices["A"].iloc[-2] - 1, places=3)
        self.assertEqual(out["dates"][0], str(idx[1].to_period("M")))                    # el primer mes con retorno es el segundo


if __name__ == "__main__":
    unittest.main()
