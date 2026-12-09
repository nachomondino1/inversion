"""P3 construct_drawdowns: caídas del S&P 500, cuánto duran y qué rindió entrar a -10/-20/-30%."""
import unittest

import numpy as np
import pandas as pd

from P3_data_preparation.construct_drawdowns import build, entry_stats, episodes


class Drawdowns(unittest.TestCase):
    @staticmethod
    def serie(vals):
        return pd.Series(vals, index=pd.date_range("2000-01-03", periods=len(vals), freq="D"), dtype=float)

    def test_episodios(self):
        s = self.serie([100, 90, 80, 85, 100, 105, 100, 95, 105, 110, 98])  # -20% recuperado; -5% (ignorada); -11% abierta
        e = episodes(s)
        self.assertEqual(len(e), 2)
        self.assertAlmostEqual(e[0]["trough"] / e[0]["peak"] - 1, -0.20)
        self.assertEqual(e[0]["recovery_date"], s.index[4])
        self.assertIsNone(e[1]["recovery_date"])  # la última sigue abierta

    def test_entrada_y_retorno_futuro(self):
        s = pd.Series(np.concatenate([[100], np.linspace(100, 70, 60), np.linspace(70, 140, 800)]),
                      index=pd.date_range("2000-01-03", periods=861, freq="D"))
        r = entry_stats(s)["rows"][1]            # entrada a -20%
        self.assertEqual(r["n"], 1)
        self.assertLess(r["extra_drop"], 0)      # después de entrar todavía cae hasta el piso
        self.assertGreater(r["entry"]["1"]["median"], 0)       # a un año ya estaba arriba
        self.assertLess(r["at_peak"]["1"]["median"], 0.1)     # comprar en el máximo rinde menos

    def test_build_estructura(self):
        d = build(self.serie(list(range(100, 60, -1)) + list(range(60, 150))))
        self.assertEqual(len(d["buckets"]), 4)
        self.assertEqual(len(d["time_in"]), 3)
        self.assertLessEqual(d["current"]["drawdown"], 0)
        self.assertGreater(len(d["weekly"]["values"]), 10)  # precio semanal para recalcular el drawdown por período
